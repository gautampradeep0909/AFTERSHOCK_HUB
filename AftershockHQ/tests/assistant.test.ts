import {test} from "node:test";
import assert from "node:assert/strict";
import {MemoryStore} from "../server/store";
import {createHandler} from "../server/handler";
import {createAssistantHandler} from "../server/assistant";
import {makeInvite} from "../server/access";

function fixture(){
 const store=new MemoryStore();
 const secret="test-only-example-secret-that-is-long-enough";
 const team=createHandler(store,secret);
 const agent=createAssistantHandler(store);
 let sequence=0;
 async function call(handler:(req:Request)=>Promise<Response>,token:string|null,path:string,action?:Record<string,unknown>){
  const headers:Record<string,string>={};
  if(token)headers.Authorization="Bearer "+token;
  if(action)headers["Content-Type"]="application/json";
  const res=await handler(new Request("https://aftershock.test"+path,{headers,method:action?"POST":"GET",body:action?JSON.stringify(action):undefined}));
  return {status:res.status,body:await res.json() as any};
 }
 const captain=(a?:Record<string,unknown>)=>call(team,makeInvite(secret,"gautam"),"/api/workspace",a);
 const member=(a?:Record<string,unknown>)=>call(team,makeInvite(secret,"akhil"),"/api/workspace",a);
 const ask=(key:string|null,view="overview")=>call(agent,key,"/api/assistant?view="+view);
 const command=(key:string,a:Record<string,unknown>)=>call(agent,key,"/api/assistant",{requestId:"test_request_"+(++sequence),...a});
 return {store,captain,member,ask,command};
}
test("only captain can issue access, token stays private and revocation is immediate",async()=>{
 const {store,captain,member,ask}=fixture();
 assert.equal((await ask(null)).status,401);
 assert.equal((await member({type:"createAssistantKey"})).status,403);
 const issued=await captain({type:"createAssistantKey"});
 assert.equal(issued.status,200);
 const key=issued.body.assistantKey;
 assert.match(key,/^asst_[A-Za-z0-9_-]{43}$/);
 const internal=(await store.read()).state;
 assert.notEqual(internal.assistantAccess!.hash,key);
 assert.ok(!JSON.stringify(internal).includes(key));
 for(const response of [issued.body.state,(await captain()).body.state,(await member()).body.state]){
  assert.equal(response.assistantEnabled,true);
  assert.ok(!JSON.stringify(response).includes("assistantAccess"));
  assert.ok(!JSON.stringify(response).includes("agentRequests"));
  assert.ok(!JSON.stringify(response).includes(internal.assistantAccess!.hash));
 }
 assert.equal((await ask(key)).status,200);
 assert.equal((await ask("asst_"+"a".repeat(43))).status,403);
 const renewed=(await captain({type:"createAssistantKey"})).body.assistantKey;
 assert.notEqual(key,renewed); assert.equal((await ask(key)).status,403);
 assert.equal((await ask(renewed)).status,200);
 assert.equal((await member({type:"revokeAssistantKey"})).status,403);
 const revoked=await captain({type:"revokeAssistantKey"});
 assert.equal(revoked.body.state.assistantEnabled,false);
 assert.equal((await ask(renewed)).status,403);
});
test("assistant manages tasks, assigns by name and reports overdue and blocked work",async()=>{
 const {captain,command,ask}=fixture();
 const key=(await captain({type:"createAssistantKey"})).body.assistantKey;
 const created=await command(key,{command:"create_task",title:"Shooter CAD",assignee:"Akhil",group:"Design",due:"2025-01-10",priority:"Urgent"});
 assert.equal(created.status,200);
 const {number}=created.body.result.task;
 assert.equal(created.body.result.task.assignee,"Akhil");
 assert.equal((await command(key,{command:"update_task",number,status:"In progress"})).status,200);
 assert.equal((await command(key,{command:"set_blocker",number,blocker:"Waiting for pulley"})).status,200);
 assert.equal((await command(key,{command:"add_checklist_item",number,item:"Confirm shaft size"})).status,200);
 const view=(await ask(key)).body.overview;
 assert.ok(view.overdue.some((t:any)=>t.number===number));
 assert.ok(view.blocked.some((t:any)=>t.number===number));
 assert.ok(view.urgent.some((t:any)=>t.number===number));
 const task=(await ask(key,"task&number="+number)).body.task;
 assert.equal(task.status,"In progress");
 assert.equal(task.checks[0].text,"Confirm shaft size");
 assert.equal((await ask(key,"tasks&assignee=Akhil")).body.tasks.find((t:any)=>t.number===number).title,"Shooter CAD");
 assert.equal((await command(key,{command:"update_task",number,due:"2027-02-30"})).status,400);
 assert.equal((await command(key,{command:"create_task",title:"Bad assignment",assignee:"Someone else"})).status,400);
});
test("assistant comments are labeled correctly and mutation retries are deduplicated",async()=>{
 const {captain,command,ask}=fixture();
 const key=(await captain({type:"createAssistantKey"})).body.assistantKey;
 const create={command:"create_task",title:"Drive tuning",requestId:"stable_create_request"};
 const first=await command(key,create);
 const second=await command(key,create);
 assert.equal(second.body.deduplicated,true);
 const {number}=first.body.result.task;
 assert.equal(second.body.result.task.number,number);
 const comment={command:"comment_task",number,comment:"Review encoder values.",requestId:"stable_comment_request",author:"gautam"};
 assert.equal((await command(key,comment)).status,200);
 assert.equal((await command(key,comment)).body.deduplicated,true);
 const task=(await ask(key,"task&number="+number)).body.task;
 assert.equal(task.commentHistory.length,1);
 assert.equal(task.commentHistory[0].author,"Aftershock Assistant");
 const activity=(await ask(key,"activity")).body.activity;
 assert.equal(activity[0].author,"assistant");
});
test("assistant handles docs and milestones but cannot delete, change access or impersonate",async()=>{
 const {captain,command,ask}=fixture();
 const key=(await captain({type:"createAssistantKey"})).body.assistantKey;
 assert.equal((await command(key,{command:"save_document",title:"Meeting notes",body:"Review chassis",category:"Resources"})).status,200);
 const docs=(await ask(key,"documents&q=Meeting%20notes")).body.documents;
 assert.equal(docs[0].author,"assistant");
 assert.equal((await ask(key,"document&id="+docs[0].id)).body.document.body,"Review chassis");
 assert.equal((await command(key,{command:"save_milestone",title:"Scrimmage",date:"2027-01-10"})).status,200);
 assert.ok((await ask(key,"calendar")).body.milestones.some((m:any)=>m.title==="Scrimmage"));
 for(const cmd of ["delete_task","delete_document","rotateInvite","revokeAssistantKey","clearSamples","billing"]){
  assert.equal((await command(key,{command:cmd})).status,400);
 }
 assert.equal((await ask(key,"team")).body.members.length,6);
});

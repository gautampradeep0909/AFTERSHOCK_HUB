import {test} from "node:test";
import assert from "node:assert/strict";
import {MemoryStore} from "../server/store";
import {createHandler} from "../server/handler";
import {makeInvite} from "../server/access";
const secret="test-only-example-secret-that-is-long-enough";
const captain=makeInvite(secret,"gautam");
const akhil=makeInvite(secret,"akhil");
const arjun=makeInvite(secret,"arjun");
function fixture(){
 const store=new MemoryStore();
 const handler=createHandler(store,secret);
 async function call(token:string|null,action?:Record<string,unknown>,query=""){
  const headers:Record<string,string>={};
  if(token)headers.Authorization="Bearer "+token;
  if(action)headers["Content-Type"]="application/json";
  const resp=await handler(new Request("https://aftershock.test/api/workspace"+query,{method:action?"POST":"GET",headers,body:action?JSON.stringify(action):undefined}));
  return {status:resp.status,body:await resp.json() as any};
 }
 return {call,store};
}
test("no account is necessary, but a valid personal link is required",async()=>{
 const {call}=fixture();
 assert.equal((await call(null)).status,401);
 assert.equal((await call(captain+"x")).status,401);
 assert.equal((await call(captain)).body.viewer,"gautam");
 const m=await call(akhil);
 assert.equal(m.body.viewer,"akhil");
 assert.equal(m.body.state.members.length,6);
 assert.ok(!JSON.stringify(m.body).includes("inviteVersion"));
});
test("captain can create, assign, set a deadline, edit and delete",async()=>{
 const {call}=fixture();
 const r=await call(captain,{type:"createTask",title:"Calibrate shooter",description:"Test shot grouping",assignee:"akhil",group:"Design",priority:"High",due:"2027-01-10"});
 assert.equal(r.status,200);
 const t=r.body.state.tasks.at(-1);
 assert.equal(t.assignee,"akhil");assert.equal(t.due,"2027-01-10");
 assert.equal((await call(akhil,{type:"createTask",title:"Unauthorized"})).status,403);
 assert.equal((await call(akhil,{type:"editTask",id:t.id,title:"Unauthorized edit"})).status,403);
 const edit=await call(captain,{type:"editTask",id:t.id,title:"Calibrate flywheels",assignee:"arjun",group:"Build",priority:"Medium",status:"To do",due:"2027-01-12"});
 assert.equal(edit.status,200);assert.equal(edit.body.state.tasks.at(-1).assignee,"arjun");
 assert.equal((await call(captain,{type:"deleteTask",id:t.id})).status,200);
 assert.ok(!(await call(captain)).body.state.tasks.some((x:any)=>x.id===t.id));
});
test("assigned teammate can change status, checklist, blocker and comments persist across members",async()=>{
 const {call}=fixture();
 const t=(await call(captain,{type:"createTask",title:"Test arm",assignee:"akhil",group:"Design"})).body.state.tasks.at(-1);
 assert.equal((await call(arjun,{type:"status",id:t.id,status:"Done"})).status,403);
 assert.equal((await call(akhil,{type:"status",id:t.id,status:"In progress"})).status,200);
 assert.equal((await call(akhil,{type:"blocker",id:t.id,body:"Waiting for bracket"})).status,200);
 const added=await call(akhil,{type:"addCheck",id:t.id,body:"Measure holes"});
 const check=added.body.state.tasks.find((x:any)=>x.id===t.id).checks[0];
 await call(akhil,{type:"toggleCheck",id:t.id,checkId:check.id,done:true});
 const comments=await Promise.all([
   call(arjun,{type:"comment",id:t.id,body:"Bracket available."}),
   call(akhil,{type:"comment",id:t.id,body:"Measuring now."})
 ]);
 assert.ok(comments.every(c=>c.status===200));
 const persisted=(await call(captain)).body.state.tasks.find((x:any)=>x.id===t.id);
 assert.equal(persisted.status,"In progress");assert.equal(persisted.comments.length,2);assert.equal(persisted.checks[0].done,true);
 assert.equal(persisted.blocker,"Waiting for bracket");
});
test("document links, milestone dates and authorship permissions",async()=>{
 const {call}=fixture();
 const doc=await call(akhil,{type:"saveDoc",title:"CAD review",category:"CAD & design",body:"Notes",url:"https://example.org/cad"});
 assert.equal(doc.status,200);
 const id=doc.body.state.docs[0].id;
 assert.equal((await call(arjun,{type:"deleteDoc",id})).status,403);
 assert.equal((await call(akhil,{type:"saveDoc",title:"Bad link",body:"test",url:"javascript:alert(1)"})).status,400);
 assert.equal((await call(akhil,{type:"saveEvent",date:"2027-01-10",title:"Meet"})).status,403);
 assert.equal((await call(captain,{type:"saveEvent",date:"2027-02-30",title:"Impossible date"})).status,400);
 assert.equal((await call(captain,{type:"saveEvent",date:"2027-01-10",title:"Meet"})).status,200);
});
test("captain can obtain a member invite and reset it; old token is rejected",async()=>{
 const {call}=fixture();
 assert.equal((await call(akhil,undefined,"?invite=arjun")).status,403);
 const invite=(await call(captain,undefined,"?invite=akhil")).body.invite;
 assert.equal(invite,akhil);
 assert.equal((await call(captain,{type:"rotateInvite",id:"akhil"})).status,200);
 assert.equal((await call(akhil)).status,403);
 const renewed=(await call(captain,undefined,"?invite=akhil")).body.invite;
 assert.notEqual(renewed,akhil);assert.equal((await call(renewed)).body.viewer,"akhil");
 assert.equal((await call(captain,{type:"rotateInvite",id:"gautam"})).status,400);
});
test("clear examples doesn't remove tasks with real updates",async()=>{
 const {call}=fixture();
 await call(akhil,{type:"comment",id:"starter-2",body:"Real progress"});
 const before=(await call(captain)).body.state.tasks;
 assert.notEqual(before.length,0);
 const result=await call(captain,{type:"clearSamples"});
 assert.equal(result.status,200);
 assert.ok(result.body.state.tasks.some((t:any)=>t.id==="starter-2"));
 assert.ok(result.body.state.tasks.every((t:any)=>!t.sample));
});
test("local preview is explicit and independent of cloud",async()=>{
 const local=createHandler(new MemoryStore(),secret,true);
 const res=await local(new Request("http://localhost:5173/api/workspace"));
 const payload=await res.json() as any;
 assert.equal(payload.viewer,"gautam");assert.equal(payload.demo,true);
});

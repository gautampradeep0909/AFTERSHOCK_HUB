import {createHash,timingSafeEqual} from "node:crypto";
import type {Store} from "./store";
import type {State,Task} from "../src/model";
import {statuses,priorities,groups,docCategories} from "../src/model";
import {applyAction} from "./core";

const SERVICE="aftershock-hq-agent-v1";
const response=(payload:unknown,status=200)=>Response.json({service:SERVICE,...(payload as object)},{status,headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"}});
const error=(message:string,status=400)=>response({error:message},status);
function tokenMatches(key:string,hash?:string){
 if(!hash||!/^asst_[A-Za-z0-9_-]{43}$/.test(key)||!/^[a-f0-9]{64}$/.test(hash))return false;
 return timingSafeEqual(Buffer.from(hash,"hex"),createHash("sha256").update(key).digest());
}
function centralDate(now=new Date()){
 const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 return ["year","month","day"].map(type=>parts.find(p=>p.type===type)!.value).join("-");
}
function plusDays(day:string,n:number){const d=new Date(day+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
const trim=(x:unknown,max=200)=>typeof x==="string"?x.trim().slice(0,max):"";
const validDate=(x:unknown,allowEmpty=false)=>{if(x===""&&allowEmpty)return "";if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x))throw new Error("Use a YYYY-MM-DD deadline.");const d=new Date(x+"T00:00:00Z");if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==x)throw new Error("Invalid date.");return x};
function taskInfo(s:State,t:Task){
 return {number:t.number,key:"AS-"+t.number,title:t.title,description:t.description,status:t.status,priority:t.priority,group:t.group,assignee:s.members.find(m=>m.id===t.assignee)?.name||"Unassigned",due:t.due||null,blocker:t.blocker||null,checklist:{done:t.checks.filter(c=>c.done).length,total:t.checks.length},comments:t.comments.length,updated:t.updated,starter:t.sample};
}
function findTask(s:State,n:unknown){
 const num=typeof n==="number"?n:Number(String(n).replace(/^AS-/i,""));
 const t=s.tasks.find(t=>t.number===num);
 if(!Number.isSafeInteger(num)||!t)throw new Error("Task not found. Look up the AS task number first.");
 return t;
}
function assignee(s:State,a:unknown){
 const key=trim(a).toLowerCase();
 if(key===""||key==="unassigned")return "";
 const m=s.members.find(m=>m.id===key||m.name.toLowerCase()===key);
 if(!m)throw new Error("Unknown assignee. List the team first.");
 return m.id;
}
function choice<T extends string>(x:unknown,allowed:readonly T[],name:string):T{
 if(typeof x!=="string"||!allowed.includes(x as T))throw new Error("Invalid "+name+".");
 return x as T;
}
function overview(s:State) {
 const today=centralDate(),soon=plusDays(today,2),open=s.tasks.filter(t=>t.status!=="Done"),byDue=(a:Task,b:Task)=>a.due.localeCompare(b.due);
 return {generatedAt:new Date().toISOString(),timezone:"America/Chicago",today,windowThrough:soon,
  totals:{all:s.tasks.length,open:open.length,done:s.tasks.length-open.length,inProgress:open.filter(t=>t.status==="In progress").length,inReview:open.filter(t=>t.status==="In review").length},
  overdue:open.filter(t=>t.due&&t.due<today).sort(byDue).map(t=>taskInfo(s,t)),
  dueSoon:open.filter(t=>t.due&&t.due>=today&&t.due<=soon).sort(byDue).map(t=>taskInfo(s,t)),
  blocked:open.filter(t=>t.blocker).map(t=>taskInfo(s,t)),
  urgent:open.filter(t=>t.priority==="Urgent").map(t=>taskInfo(s,t)),
  unassigned:open.filter(t=>!t.assignee).map(t=>taskInfo(s,t)),
  workload:s.members.map(m=>({name:m.name,group:m.group,open:open.filter(t=>t.assignee===m.id).length,done:s.tasks.filter(t=>t.assignee===m.id&&t.status==="Done").length})),
  upcomingMilestones:s.events.filter(e=>e.date>=today&&e.date<=plusDays(today,7)).sort((a,b)=>a.date.localeCompare(b.date)),
  recentActivity:s.activity.slice(0,15),exampleTaskCount:s.tasks.filter(t=>t.sample).length};
}
function readView(s:State,url:URL){
 const view=url.searchParams.get("view")||"overview";
 switch(view){
 case "overview":return {overview:overview(s)};
 case "tasks":{
  let tasks=s.tasks;
  const who=url.searchParams.get("assignee"),status=url.searchParams.get("status"),group=url.searchParams.get("group"),q=trim(url.searchParams.get("q")).toLowerCase();
  if(who)tasks=tasks.filter(t=>t.assignee===assignee(s,who));
  if(status)tasks=tasks.filter(t=>t.status===status);
  if(group)tasks=tasks.filter(t=>t.group===group);
  if(q)tasks=tasks.filter(t=>[t.title,t.description,"AS-"+t.number,t.group].join(" ").toLowerCase().includes(q));
  return {total:tasks.length,tasks:tasks.slice(0,100).map(t=>taskInfo(s,t))};
 }
 case "task":{
  const task=findTask(s,url.searchParams.get("number"));
  return {task:{...taskInfo(s,task),checks:task.checks,commentHistory:task.comments.slice(-30).map(c=>({...c,author:s.members.find(m=>m.id===c.author)?.name||(c.author==="assistant"?"Aftershock Assistant":c.author)}))}};
 }
 case "team":return {members:s.members.map(({id,name,group,role})=>({id,name,group,role}))};
 case "documents":{
  const q=trim(url.searchParams.get("q")).toLowerCase(),docs=s.docs.filter(d=>!q||[d.title,d.category,d.body].join(" ").toLowerCase().includes(q));
  return {total:docs.length,documents:docs.slice(0,50).map(d=>({id:d.id,title:d.title,category:d.category,url:d.url,author:d.author,updated:d.at,starter:d.sample}))};
 }
 case "document":{const doc=s.docs.find(d=>d.id===url.searchParams.get("id"));if(!doc)throw new Error("Document not found.");return {document:doc}}
 case "calendar":return {tasks:s.tasks.filter(t=>t.due).map(t=>taskInfo(s,t)),milestones:s.events};
 case "activity":return {activity:s.activity.slice(0,50)};
 default:throw new Error("Unknown view.");
 }
}
function agentCommand(s:State,a:Record<string,unknown>){
 const cmd=trim(a.command,60);
 let action:Record<string,any>,number:number|undefined;
 switch(cmd){
 case "create_task":{
  if(!trim(a.title,180))throw new Error("Task title is required.");
  action={type:"createTask",title:a.title,description:a.description??"",assignee:a.assignee===undefined?"":assignee(s,a.assignee),group:a.group===undefined?"Team":choice(a.group,groups,"subteam"),priority:a.priority===undefined?"Medium":choice(a.priority,priorities,"priority"),status:"To do",due:a.due===undefined?"":validDate(a.due,true)};
  number=s.nextNumber;break;
 }
 case "update_task":{
  const t=findTask(s,a.number);number=t.number;
  if(!["title","description","assignee","group","priority","status","due"].some(k=>a[k]!==undefined))throw new Error("No task changes provided.");
  action={type:"editTask",id:t.id,title:a.title??t.title,description:a.description??t.description,assignee:a.assignee===undefined?t.assignee:assignee(s,a.assignee),group:a.group===undefined?t.group:choice(a.group,groups,"subteam"),priority:a.priority===undefined?t.priority:choice(a.priority,priorities,"priority"),status:a.status===undefined?t.status:choice(a.status,statuses,"status"),due:a.due===undefined?t.due:validDate(a.due,true)};break;
 }
 case "comment_task":{const t=findTask(s,a.number);number=t.number;action={type:"comment",id:t.id,body:a.comment};break}
 case "set_blocker":{const t=findTask(s,a.number);number=t.number;if(typeof a.blocker!=="string")throw new Error("Blocker text required.");action={type:"blocker",id:t.id,body:a.blocker};break}
 case "add_checklist_item":{const t=findTask(s,a.number);number=t.number;action={type:"addCheck",id:t.id,body:a.item};break}
 case "save_document":{
  const existing=a.id?s.docs.find(d=>d.id===a.id):null;if(a.id&&!existing)throw new Error("Document not found.");
  action={type:"saveDoc",id:existing?.id,title:a.title??existing?.title,body:a.body??existing?.body,url:a.url??existing?.url,category:a.category===undefined?(existing?.category||"Resources"):choice(a.category,docCategories,"category")};break;
 }
 case "save_milestone":{
  const existing=a.id?s.events.find(e=>e.id===a.id):null;if(a.id&&!existing)throw new Error("Milestone not found.");
  action={type:"saveEvent",id:existing?.id,title:a.title??existing?.title,date:validDate(a.date??existing?.date),notes:a.notes??existing?.notes};break;
 }
 default:throw new Error("This command is not permitted. The assistant cannot delete data, reset invitations, change access or manage billing.");
 }
 const next=applyAction(s,"gautam",action,"assistant");
 const found=number===undefined?undefined:next.tasks.find(t=>t.number===number);
 const result=found?{task:taskInfo(next,found)}:{message:cmd==="save_document"?"Document saved.":"Milestone saved."};
 return {next,result};
}
export function createAssistantHandler(store:Store){
 return async(req:Request):Promise<Response>=>{
  const auth=req.headers.get("authorization"),key=auth?.startsWith("Bearer ")?auth.slice(7):"";
  if(!/^asst_[A-Za-z0-9_-]{43}$/.test(key))return error("Valid assistant access key required.",401);
  if(req.method!=="GET"&&req.method!=="POST")return error("Method not allowed.",405);
  let action:Record<string,unknown>|null=null;
  if(req.method==="POST"){
   if(!req.headers.get("content-type")?.includes("application/json"))return error("Expected JSON.",415);
   try{const body=await req.text();if(body.length>60000)return error("Request too large.",413);action=JSON.parse(body);if(!action||typeof action!=="object"||Array.isArray(action))return error("Invalid request.");if(!/^[A-Za-z0-9_-]{8,100}$/.test(String(action.requestId)))return error("A unique requestId is required.");}catch{return error("Invalid JSON.")}
  }
  try{
   for(let retry=0;retry<6;retry++){
    const {state,version}=await store.read();
    if(!tokenMatches(key,state.assistantAccess?.hash))return error("Assistant access is invalid or has been revoked.",403);
    if(req.method==="GET"){
     try{return response(readView(state,new URL(req.url)))}catch(e){return error(e instanceof Error?e.message:"Invalid view.")}
    }
    const previous=state.agentRequests?.find(x=>x.id===action!.requestId);
    if(previous)return response({result:previous.result,deduplicated:true});
    let update;
    try{update=agentCommand(state,action!)}catch(e){return error(e instanceof Error?e.message:"Invalid command.")}
    update.next.agentRequests=[...(state.agentRequests||[]),{id:String(action!.requestId),result:update.result}].slice(-150);
    while(update.next.agentRequests.length>1&&JSON.stringify(update.next).length>1200000)update.next.agentRequests.shift();
    if(JSON.stringify(update.next).length>1200000)return error("Workspace is full. Export and remove unused content.",409);
    if(await store.compareAndSwap(version,update.next))return response({result:update.result});
   }
   return error("The board changed during this update. Retry using the same requestId.",409);
  }catch{return error("Database unavailable.",503)}
 }
}

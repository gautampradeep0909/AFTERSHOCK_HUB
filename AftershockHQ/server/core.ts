import {statuses,priorities,groups,docCategories,type State,type Task} from "../src/model";
export class PermissionError extends Error {}
const uid=()=>crypto.randomUUID();
const str=(x:unknown,max=1000)=>typeof x==="string"?x.trim().slice(0,max):"";
const date=(x:unknown)=>{if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x))return "";const parsed=new Date(x+"T00:00:00Z");return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===x?x:""};
const url=(x:unknown)=>{const val=str(x,2000);if(!val)return "";try{const u=new URL(val);if(u.protocol==="https:"||u.protocol==="http:")return u.toString()}catch{}throw new Error("Use a valid http or https link.")};
export function publicState(s:State):State {
 const {assistantAccess,agentRequests,assistantEnabled,...safe}=s;
 return {...safe,assistantEnabled:!!assistantAccess,members:s.members.map(({inviteVersion,...m})=>m)};
}
export function applyAction(state:State,viewer:string,a:Record<string,any>,actor=viewer):State {
 const s=structuredClone(state);
 const m=s.members.find(m=>m.id===viewer);
 if(!m)throw new PermissionError("Unknown team member.");
 const captain=m.id==="gautam";const now=new Date().toISOString();
 const log=(message:string)=>{s.activity.unshift({id:uid(),author:actor,message,at:now});s.activity=s.activity.slice(0,150)};
 const needCaptain=()=>{if(!captain)throw new PermissionError("Only Gautam can manage tasks and the roster.")};
 const task=()=>{const t=s.tasks.find(t=>t.id===a.id);if(!t)throw new Error("Task not found.");return t};
 const editable=(t:Task)=>{if(!captain&&t.assignee!==m.id)throw new PermissionError("Only Gautam or the assignee can change this task.")};
 const assign=(id:unknown)=>s.members.some(m=>m.id===id)?String(id):"";
 switch(a.type){
 case "createTask": {needCaptain();const title=str(a.title,180);if(!title)throw new Error("Enter a task title.");if(s.tasks.length>=500)throw new Error("Task limit reached.");const t:Task={id:uid(),number:s.nextNumber++,title,description:str(a.description,8000),status:statuses.includes(a.status)?a.status:"To do",priority:priorities.includes(a.priority)?a.priority:"Medium",group:groups.includes(a.group)?a.group:"Team",assignee:assign(a.assignee),due:date(a.due),created:now,updated:now,blocker:"",sample:false,comments:[],checks:[]};s.tasks.push(t);log("Created AS-"+t.number+" · "+title);break}
 case "editTask": {const t=task();needCaptain();const title=str(a.title,180);if(!title)throw new Error("Enter a task title.");Object.assign(t,{title,description:str(a.description,8000),priority:priorities.includes(a.priority)?a.priority:t.priority,group:groups.includes(a.group)?a.group:t.group,assignee:assign(a.assignee),due:date(a.due),status:statuses.includes(a.status)?a.status:t.status,updated:now,sample:false});log("Updated AS-"+t.number+" · "+t.title);break}
 case "status": {const t=task();editable(t);if(!statuses.includes(a.status))throw new Error("Invalid status.");t.status=a.status;t.updated=now;t.sample=false;log("Moved AS-"+t.number+" to "+t.status);break}
 case "blocker": {const t=task();editable(t);t.blocker=str(a.body,1500);t.updated=now;t.sample=false;log((t.blocker?"Flagged blocker on ":"Cleared blocker on ")+"AS-"+t.number);break}
 case "comment": {const t=task(),body=str(a.body,4000);if(!body)throw new Error("Write a comment first.");if(t.comments.length>=200)throw new Error("Comment limit reached.");t.comments.push({id:uid(),author:actor,body,at:now});t.updated=now;t.sample=false;log("Commented on AS-"+t.number);break}
 case "addCheck": {const t=task();editable(t);const text=str(a.body,250);if(!text)throw new Error("Enter a checklist item.");if(t.checks.length>=40)throw new Error("Checklist limit reached.");t.checks.push({id:uid(),text,done:false});t.updated=now;t.sample=false;break}
 case "toggleCheck": {const t=task();editable(t);const check=t.checks.find(c=>c.id===a.checkId);if(!check)throw new Error("Checklist item not found.");check.done=!!a.done;t.updated=now;t.sample=false;break}
 case "deleteTask": {needCaptain();const t=task();s.tasks=s.tasks.filter(x=>x.id!==t.id);log("Deleted AS-"+t.number+" · "+t.title);break}
 case "saveDoc": {const title=str(a.title,180),body=str(a.body,24000),link=url(a.url);if(!title||(!body&&!link))throw new Error("Add a title and content or a link.");const old=s.docs.find(d=>d.id===a.id);if(old&&!captain&&old.author!==m.id)throw new PermissionError("Only the author or Gautam can edit this document.");const doc={id:old?.id||uid(),title,category:docCategories.includes(a.category)?a.category:"Resources",body,url:link,author:old?.author||actor,at:now,sample:false};if(old)s.docs=s.docs.map(d=>d.id===old.id?doc:d);else {if(s.docs.length>=150)throw new Error("Document limit reached.");s.docs.unshift(doc)}log((old?"Updated ":"Added ")+"document · "+title);break}
 case "deleteDoc": {const d=s.docs.find(d=>d.id===a.id);if(!d)throw new Error("Document not found.");if(!captain&&d.author!==m.id)throw new PermissionError("Only the author or Gautam can delete this document.");s.docs=s.docs.filter(d=>d.id!==a.id);log("Deleted document · "+d.title);break}
 case "saveEvent": {needCaptain();const title=str(a.title,180),day=date(a.date);if(!title||!day)throw new Error("Enter a title and date.");const existing=s.events.find(e=>e.id===a.id);const ev={id:existing?.id||uid(),title,date:day,notes:str(a.notes,4000),author:actor,sample:false};if(existing)s.events=s.events.map(e=>e.id===existing.id?ev:e);else {if(s.events.length>=100)throw new Error("Milestone limit reached.");s.events.push(ev)}log("Saved milestone · "+title);break}
 case "deleteEvent": {needCaptain();s.events=s.events.filter(e=>e.id!==a.id);log("Removed milestone");break}
 case "rotateInvite": {needCaptain();const member=s.members.find(x=>x.id===a.id&&x.id!=="gautam");if(!member)throw new Error("Member not found.");member.inviteVersion=(member.inviteVersion||1)+1;log("Reset invite for "+member.name);break}
 case "clearSamples": {needCaptain();s.tasks=s.tasks.filter(t=>!t.sample);s.docs=s.docs.filter(d=>!d.sample);s.events=s.events.filter(e=>!e.sample);log("Removed starter examples.");break}
 default: throw new Error("Unknown action.");
 }
 if(JSON.stringify(s).length>1200000)throw new Error("Workspace is full. Export and remove unused content.");
 return s;
}

import {createHash,randomBytes,randomUUID} from "node:crypto";
import type {Store} from "./store";
import {makeInvite,verifyInvite} from "./access";
import {applyAction,PermissionError,publicState} from "./core";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
const error=(message:string,status=400)=>reply({error:message},status);
export function createHandler(store:Store,secret:string,localDemo=false){
 return async(req:Request):Promise<Response>=>{
  const url=new URL(req.url);
  const auth=req.headers.get("authorization");
  const invite=localDemo&&!auth?{id:"gautam",version:1}:verifyInvite(secret,auth?.startsWith("Bearer ")?auth.slice(7):null);
  if(!invite)return error("Open your personal team invite link to access the workspace.",401);
  if(req.method!=="GET"&&req.method!=="POST")return error("Method not allowed.",405);
  let a:Record<string,any>|null=null;
  if(req.method==="POST"){
   if(!req.headers.get("content-type")?.includes("application/json"))return error("Expected JSON.",415);
   try {
    const raw=await req.text();if(raw.length>100000)return error("Update is too large.",413);
    a=JSON.parse(raw);if(!a||typeof a!=="object"||Array.isArray(a))return error("Invalid update.");
   } catch {return error("Invalid JSON.")}
  }
  try{
   for(let attempt=0;attempt<6;attempt++){
    const {state,version}=await store.read();
    const member=state.members.find(m=>m.id===invite.id);
    if(!member||(member.inviteVersion||1)!==invite.version)return error("This invite has been reset. Ask Gautam for a new link.",403);
    // Invite tokens are returned only after a valid captain token is verified.
    if(req.method==="GET"){
     const memberId=url.searchParams.get("invite");
     if(memberId){
      if(member.id!=="gautam")return error("Only the captain can create invite links.",403);
      if(localDemo)return error("Invites are available after deployment.",400);
      const target=state.members.find(m=>m.id===memberId);
      if(!target)return error("Member not found.",404);
      return reply({invite:makeInvite(secret,target.id,target.inviteVersion||1)});
     }
     return reply({state:publicState(state),viewer:member.id,version,demo:localDemo});
    }
    if(a!.type==="createAssistantKey"||a!.type==="revokeAssistantKey"){
     if(member.id!=="gautam")return error("Only the captain can manage assistant access.",403);
     if(localDemo)return error("Assistant connection requires the deployed workspace.",400);
     const next=structuredClone(state);
     const key=a!.type==="createAssistantKey"?"asst_"+randomBytes(32).toString("base64url"):null;
     if(key)next.assistantAccess={hash:createHash("sha256").update(key).digest("hex"),createdAt:new Date().toISOString()};
     else delete next.assistantAccess;
     next.agentRequests=[];
     next.activity.unshift({id:randomUUID(),author:"gautam",message:key?"Issued assistant access key":"Revoked assistant access key",at:new Date().toISOString()});
     next.activity=next.activity.slice(0,150);
     if(await store.compareAndSwap(version,next))return reply({state:publicState(next),viewer:member.id,version:version+1,demo:localDemo,assistantKey:key});
     continue;
    }
    let next;
    try{next=applyAction(state,member.id,a!)}catch(e){
     return error(e instanceof Error?e.message:"Invalid update.",e instanceof PermissionError?403:400);
    }
    if(await store.compareAndSwap(version,next))return reply({state:publicState(next),viewer:member.id,version:version+1,demo:localDemo});
   }
   return error("Someone else updated the board. Please retry.",409);
  }catch(e){
   console.error("Workspace storage request failed:",e instanceof Error?e.name:"Unknown error");
   return error("Database connection is unavailable. Check the Vercel environment variables and run the database setup command.",503);
  }
 }
}

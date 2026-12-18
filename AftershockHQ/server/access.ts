import {createHmac, timingSafeEqual} from "node:crypto";
import {roster} from "./seed";
export function makeInvite(secret:string,id:string,version=1){
 if(secret.length<32)throw new Error("Access secret is not configured.");
 if(!roster.some(m=>m.id===id)||!Number.isSafeInteger(version)||version<1)throw new Error("Invalid member.");
 const payload=id+"."+version;
 const signature=createHmac("sha256",secret).update("aftershock-invite-v1:"+payload).digest("base64url");
 return payload+"."+signature;
}
export function verifyInvite(secret:string,token:string|null){
 if(!token||token.length>160||secret.length<32)return null;
 const [id,versionString,signature,...rest]=token.split(".");
 const version=Number(versionString);
 if(rest.length||!id||!signature||!roster.some(m=>m.id===id)||!Number.isSafeInteger(version)||version<1||String(version)!==versionString)return null;
 const expected=makeInvite(secret,id,version);
 const a=Buffer.from(token),b=Buffer.from(expected);
 return a.length===b.length&&timingSafeEqual(a,b)?{id,version}:null;
}

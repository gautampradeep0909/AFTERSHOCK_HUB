import {defineConfig,type Plugin} from "vite";
import react from "@vitejs/plugin-react";
import {MemoryStore} from "./server/store";
import {createHandler} from "./server/handler";
import {randomBytes} from "node:crypto";
// Local demo only. Never included in the production client or deployed API.
function localDemo():Plugin {
 const store=new MemoryStore();
 const handler=createHandler(store,randomBytes(32).toString("hex"),true);
 return {
  name:"aftershock-local-demo",
  configureServer(server){
   server.middlewares.use(async(req,res,next)=>{
    if(!req.url?.startsWith("/api/workspace"))return next();
    try{
     const headers=new Headers();
     for(const [key,value] of Object.entries(req.headers)){if(value!==undefined)headers.set(key,Array.isArray(value)?value.join(","):value)}
     const chunks:Buffer[]=[];
     if(req.method==="POST")for await(const chunk of req)chunks.push(Buffer.from(chunk));
     const url=new URL(req.url,"http://"+(req.headers.host||"localhost"));
     const response=await handler(new Request(url,{method:req.method,headers,body:req.method==="POST"?Buffer.concat(chunks).toString("utf8"):undefined}));
     res.statusCode=response.status;response.headers.forEach((v,k)=>res.setHeader(k,v));
     res.end(Buffer.from(await response.arrayBuffer()));
    }catch{
     res.statusCode=500;res.setHeader("Content-Type","application/json");res.end(JSON.stringify({error:"Local demo request failed."}));
    }
   });
  }
 }
}
export default defineConfig({plugins:[react(),localDemo()]});

import {NeonStore} from "../server/neon-store";
import {createHandler} from "../server/handler";
export default {
 async fetch(request:Request){
  const secret=process.env.WORKSPACE_SECRET||"";
  const databaseUrl=process.env.DATABASE_URL||process.env.POSTGRES_URL||process.env.NEON_DATABASE_URL||"";
  if(secret.length<32||!databaseUrl)return Response.json({error:"Workspace setup is incomplete. Link a Neon database and add WORKSPACE_SECRET in Vercel."},{status:503,headers:{"Cache-Control":"no-store"}});
  return createHandler(new NeonStore(databaseUrl),secret)(request);
 }
};

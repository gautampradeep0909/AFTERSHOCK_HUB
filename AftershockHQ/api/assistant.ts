import {NeonStore} from "../server/neon-store";
import {createAssistantHandler} from "../server/assistant";

export default {
 async fetch(request:Request){
  const databaseUrl=process.env.DATABASE_URL||process.env.POSTGRES_URL||process.env.NEON_DATABASE_URL||"";
  if(!databaseUrl)return Response.json({error:"Workspace setup is incomplete."},{status:503,headers:{"Cache-Control":"no-store"}});
  return createAssistantHandler(new NeonStore(databaseUrl))(request);
 }
};

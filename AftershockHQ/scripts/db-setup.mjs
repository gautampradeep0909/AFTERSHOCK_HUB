import {neon} from "@neondatabase/serverless";
const url=process.env.DATABASE_URL||process.env.POSTGRES_URL||process.env.NEON_DATABASE_URL;
if(!url){console.error("Missing DATABASE_URL. Connect Neon, then pull production env variables to .env.local.");process.exit(1)}
try{
 const sql=neon(url);
 await sql`CREATE TABLE IF NOT EXISTS aftershock_workspace (
  id text PRIMARY KEY,
  data jsonb NOT NULL,
  version integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT NOW()
 )`;
 console.log("Database ready. Existing tasks were not modified.");
}catch(error){
 console.error("Database setup failed. Check the database connection and environment variable. No credentials were printed.");
 process.exit(1);
}

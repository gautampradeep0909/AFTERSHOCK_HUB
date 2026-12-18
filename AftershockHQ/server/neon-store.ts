import {neon} from "@neondatabase/serverless";
import type {State} from "../src/model";
import type {Store} from "./store";
import {initialState} from "./seed";
export class NeonStore implements Store {
 private sql;
 constructor(databaseUrl:string){this.sql=neon(databaseUrl)}
 async read(){
  let rows;
  try { rows=await this.sql`SELECT data, version FROM aftershock_workspace WHERE id = 'main'`; }
  catch(error) {
   // First-run bootstrap only. No existing rows are changed. This code is reached
   // after the signed invite has passed validation in the API handler.
   if((error as {code?:string})?.code!=="42P01")throw error;
   await this.sql`CREATE TABLE IF NOT EXISTS aftershock_workspace (
    id text PRIMARY KEY, data jsonb NOT NULL, version integer NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT NOW()
   )`;
   rows=await this.sql`SELECT data, version FROM aftershock_workspace WHERE id = 'main'`;
  }
  if(!rows.length){
   const seed=JSON.stringify(initialState());
   await this.sql`INSERT INTO aftershock_workspace (id,data,version) VALUES ('main',${seed}::jsonb,0) ON CONFLICT (id) DO NOTHING`;
   rows=await this.sql`SELECT data, version FROM aftershock_workspace WHERE id = 'main'`;
  }
  if(!rows.length)throw new Error("Workspace not initialized.");
  const r=rows[0];
  return {state:(typeof r.data==="string"?JSON.parse(r.data):r.data) as State,version:Number(r.version)};
 }
 async compareAndSwap(version:number,state:State){
  const payload=JSON.stringify(state);
  const result=await this.sql`UPDATE aftershock_workspace SET data = ${payload}::jsonb, version = version+1, updated_at = NOW() WHERE id = 'main' AND version = ${version} RETURNING version`;
  return result.length===1;
 }
}

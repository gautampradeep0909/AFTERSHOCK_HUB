import fs from "node:fs";
import {randomBytes} from "node:crypto";
const file=".aftershock-secret";
if(!fs.existsSync(file))fs.writeFileSync(file,randomBytes(32).toString("hex")+"\n",{flag:"wx",mode:0o600});
const secret=fs.readFileSync(file,"utf8").trim();
if(secret.length<32)throw new Error(".aftershock-secret is invalid.");
console.log("\nCopy the following value into WORKSPACE_SECRET in Vercel. Keep it private.\n");
console.log(secret);
console.log("\nThis value is stored locally in .aftershock-secret. Do not upload or share that file.\n");

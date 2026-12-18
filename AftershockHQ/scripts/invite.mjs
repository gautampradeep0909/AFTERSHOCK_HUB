import fs from "node:fs";
import {createHmac} from "node:crypto";
const url=process.argv[2],member=process.argv[3]||"gautam";
if(!url){console.log("Usage: npm run invite -- https://your-project.vercel.app");process.exit(1)}
const base=new URL(url);
if(base.protocol!=="https:")throw new Error("Use the HTTPS production URL.");
if(!["gautam","akhil","arjun","roshan","alwin","saineel"].includes(member))throw new Error("Unknown team member.");
const secret=fs.readFileSync(".aftershock-secret","utf8").trim();
const payload=member+".1";
const token=payload+"."+createHmac("sha256",secret).update("aftershock-invite-v1:"+payload).digest("base64url");
console.log("\nPrivate initial invite link (version 1). Do not share the captain link.\n");
console.log(base.origin+"/#invite="+token);
console.log("\nFor teammates or reset links, use Team > Copy invite in the captain dashboard.");

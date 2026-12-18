import type {State, Task} from "../src/model";
export const roster = [
 {id:"gautam",name:"Gautam",group:"Design",color:"#ff7044",role:"Captain"},
 {id:"akhil",name:"Akhil",group:"Design",color:"#a78bfa",role:"Member"},
 {id:"arjun",name:"Arjun",group:"Build",color:"#19a974",role:"Member"},
 {id:"roshan",name:"Roshan",group:"Build",color:"#e8ad36",role:"Member"},
 {id:"alwin",name:"Alwin",group:"Code",color:"#347de3",role:"Member"},
 {id:"saineel",name:"Saineel",group:"Code",color:"#d56aa7",role:"Member"}
] as const;
export function initialState():State {
 const now=new Date().toISOString();
 const sample=(number:number,title:string,group:Task["group"],assignee:string,status:Task["status"],priority:Task["priority"],description:string,checks:string[]=[]):Task=>({id:"starter-"+number,number,title,group,assignee,status,priority,description,due:"",created:now,updated:now,blocker:"",sample:true,comments:[],checks:checks.map((text,i)=>({id:number+"-"+i,text,done:false}))});
 return {project:"Competition robot",nextNumber:9,members:roster.map(m=>({...m,inviteVersion:1})),tasks:[
 sample(1,"Review intake CAD","Design","gautam","To do","High","Check clearance, mounting geometry and intake path before manufacturing.",["Confirm dimensions","Review with build team"]),
 sample(2,"Model shooter assembly","Design","akhil","In progress","High","Prepare a CAD assembly and verify fit against the chassis.",["Check mounting pattern","Share CAD link"]),
 sample(3,"Inspect drivetrain hardware","Build","arjun","To do","Medium","Check fasteners, wheels and mounting alignment."),
 sample(4,"Organize spare parts and tools","Build","roshan","To do","Low","Inventory the tools and replacement hardware for the next meet."),
 sample(5,"Tune teleop drive controls","Code","alwin","In progress","High","Test joystick response and improve driver control."),
 sample(6,"Plan autonomous test routine","Code","saineel","In review","Medium","Draft test cases for autonomous sequences."),
 sample(7,"Draft robot subsystem checklist","Team","gautam","Done","Medium","Starter checklist for mechanical and programming reviews."),
 sample(8,"Document wiring layout","Build","roshan","In review","Medium","Record port assignments and label key connections.")
 ],docs:[
 {id:"starter-doc1",title:"Engineering notebook",category:"Engineering notebook",body:"Use this notebook to record decisions, sketches, iterations and what the team learns.\n\nDate:\nSubsystem:\nDecision and reason:\nEvidence or test result:\nNext steps:",url:"",author:"gautam",at:now,sample:true},
 {id:"starter-doc2",title:"Robot test log",category:"Code & testing",body:"Test ID:\nDate:\nRobot configuration:\nExpected result:\nActual result:\nPass / fail:\nNext action:",url:"",author:"gautam",at:now,sample:true},
 {id:"starter-doc3",title:"Meeting notes",category:"Meeting notes",body:"Agenda\n- Progress by subsystem\n- Blockers\n- Upcoming deadlines\n\nDecisions\n\nAction items",url:"",author:"gautam",at:now,sample:true}
 ],events:[],activity:[{id:"welcome",author:"gautam",message:"Workspace created. Starter items are examples, not assigned team commitments.",at:now}]};
}

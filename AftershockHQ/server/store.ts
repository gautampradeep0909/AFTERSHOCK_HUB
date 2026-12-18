import type {State} from "../src/model";
import {initialState} from "./seed";
export interface Store {
 read():Promise<{state:State;version:number}>;
 compareAndSwap(version:number,state:State):Promise<boolean>;
}
export class MemoryStore implements Store {
 private state:State;
 private version=0;
 constructor(state:State=initialState()){this.state=structuredClone(state)}
 async read(){return {state:structuredClone(this.state),version:this.version}}
 async compareAndSwap(version:number,state:State){
  if(version!==this.version)return false;
  this.state=structuredClone(state);
  this.version++;
  return true;
 }
}

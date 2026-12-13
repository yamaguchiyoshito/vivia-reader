// Minimal synthetic adapter used to test the common contract, not a live connector.
import {normalize} from '../core/evidence.mjs';
export class FixtureAdapter{
 constructor(items,{complete=true,nextCursor='done',fail=false}={}){this.items=items;this.complete=complete;this.nextCursor=nextCursor;this.fail=fail}
 async capabilities(){return {delta:true,deletion:false}}
 async discover(){return {items:this.items.map((_,i)=>i),complete:this.complete,next_cursor:this.nextCursor}}
 async fetchDelta(){return this.discover()}
 async fetch(i){if(this.fail)throw Error('Fixture failure');return this.items[i]}
 async normalize(raw,source,now){return [normalize(raw,source,now)]}
 async healthCheck(){return {status:'ready',synthetic:true}}
}

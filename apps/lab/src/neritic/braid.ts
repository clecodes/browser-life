import type {Body,Mode} from "./model.ts";
import {DAY,key} from "../tidepool/water.ts";
export function distance(m:Body,round:number,arm:Mode,t:number,seed:number){
 if(m.lobes.length<2)return 1;
 if(round===33&&(t<=4*DAY||arm==="clone"))return 1;
 if(round===32&&(t<=4*DAY||arm==="clone"||arm==="redraw"))return 1;
 if(round===31){
 if(t<=4*DAY||arm==="off")return 1;
 if(arm==="clone")return m.fabric!.at(-1)!>2?2:1;
 if(arm==="redraw")return 1+(key(seed,t,m.id+72931)&1);
 }
 return 2;
}

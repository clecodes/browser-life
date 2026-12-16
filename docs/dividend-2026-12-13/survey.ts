import {row} from "../../apps/lab/src/dividend/census.ts";
const [a,b]=Deno.args.map(Number);
if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<1||b<a||b>999999)throw Error("Usage: survey.ts FIRST LAST");
for(let seed=a;seed<=b;seed++)console.log(JSON.stringify(row(seed)));

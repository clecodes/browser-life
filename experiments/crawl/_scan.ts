
import { Body, copyError, defaultCrawlConfig, founderGenome, rng } from '../../apps/lab/src/crawl/kernel.ts';
const base: any = defaultCrawlConfig();
const V: Record<string, any> = {}; const part=Number(Deno.args[0]);
let z=0; for (const weigh of [false,true]) for (const squeeze of [.5,.6]) for (const _tau of [8,15,25]) for (const gravity of [.001,.002]) if (z++%2===part) V[[weigh?'weigh':'touch',squeeze,_tau,gravity].join(' ')]={weigh,squeeze,_tau,gravity};
for (const [k, v] of Object.entries(V)) {
  const c = { ...base, ...v }; const out: string[] = [];
  for (const e of [1,2,3]) { const r = rng(7+e); let two=0, some=0, best=0;
    for (let i=0;i<600;i++){ const g=founderGenome(); if(v._tau) for(const s of g.springs) s[2]=v._tau; for(let q=0;q<e;) if(copyError(g,r,16)) q++;
      if(!g.wires.length) continue; const b=new Body(g,0); for(let t=0;t<5000;t++) b.move(c); const f=b.middle(); for(let t=0;t<5000;t++) b.move(c); const d=Math.abs(b.middle()-f)*2; if(d>=2) two++; if(d>=.2) some++; if(d>best) best=d; }
    out.push(two+'/'+some+' best '+best.toFixed(1)); }
  console.log(k.padEnd(20), out.join('   '));
}

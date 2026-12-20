// Independent terminal assay. The census alone cannot locate free material.
import {pool} from "../../apps/lab/src/estuary/pool.ts";
import {DAY,H} from "../../apps/lab/src/tidepool/water.ts";
const g=pool(47,Number(process.argv[2]));
while(g.t<12*DAY){g.step();g.check()}
console.log(JSON.stringify({seed:g.seed,grains:g.dust.length,glass:g.dust.filter(a=>a.y<150||a.y>H-150).length,charged:g.dust.filter(a=>a.energy).length,readyInterior:g.nodes.filter(a=>a.links.length===2&&a.stock>=3).length,cells:g.nodes.length}))

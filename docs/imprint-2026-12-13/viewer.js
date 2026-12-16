async (page) => {
 const select=(id,value)=>page.selectOption("#"+id,value);
 const click=id=>page.click("#"+id);
 const txt=id=>page.locator("#"+id).innerText();
 const check=async(id,part)=>{
  const s=await txt(id);
  if(!s.includes(part))throw Error(id+" missing "+part+" in "+s);
 };
 const seek=t=>page.locator("#seek").evaluate((e,t)=>{e.value=String(t);e.dispatchEvent(new Event("input"))},t);
 const now=async t=>{if(+(await page.locator("#seek").inputValue())!==t)throw Error("expected tick "+t)};
 await page.waitForFunction(()=>document.querySelector("#clock").textContent.includes("569"));
 await check("origin","2629");await check("contrast","+35.5");await check("contrast","-33.7");await check("scores","69.0%");
 await click("prev");await now(568);await click("next");await now(569);
 await click("replay");await page.waitForFunction(()=>document.querySelector("#play").textContent==="Play");await now(569);
 await click("end");await now(2400);await check("scores","29,852");await check("scores","82.5%");
 await select("example","early");await now(613);await check("origin","agreed");
 await click("otherSide");await now(613);await check("origin","refused");
 await select("stops","688");await check("origin","Both sides agree");
 await click("mainSide");await now(688);
 await seek(635);await check("origin","brace holds");
 await select("example","build");await now(652);await click("step");await check("origin","breaks");
 await select("example","bridge");await now(814);await seek(912);await check("origin","breaks");
 await select("example","wrong");await now(1206);await check("origin","2 charge lost");await seek(1301);await check("inspect","0 → -1");
 await select("view","full");await select("layer","charge");await click("trails");await select("layer","outcome");
 await select("view","follow");await select("layer","memory");await click("trails");
 await select("example","lesson");
 // Pick an actual projected link, then check that an unrelated tick cannot impersonate the selected bond.
 const box=await page.locator("#tank").boundingBox();
 let picked=false;
 for(let dy=-12;dy<16&&!picked;dy+=4){
  await page.mouse.click(box.x+box.width*.32,box.y+box.height*.52+dy);
  picked=await page.locator("#return").isVisible();
 }
 if(!picked)throw Error("could not pick a projected edge");
 const selected=await txt("focus");await click("otherSide");await check("focus",selected.slice(0,4));await click("mainSide");await check("focus",selected);
 await seek(0);await check("focus","Link gone");await click("return");
 await page.fill("#seed","36");await select("control","neutral");await click("apply");
 await check("mainSide","Evolving");await click("otherSide");await check("otherSide","Neutral");
 await select("water","noise");await click("free");await click("apply");await click("end");await check("clock","Random");
 await click("play");await page.waitForFunction(()=>Number(document.querySelector("#seek").value)>0);await click("play");
 await click("help");await click("close");
 await select("example","lesson");await now(569);
 if(await txt("error"))throw Error(await txt("error"));
 for(const width of [320,375,768,1080,1440]){
  await page.setViewportSize({width,height:1010});
  await page.waitForTimeout(70);
  if(await page.evaluate(()=>document.body.scrollWidth>innerWidth))throw Error("overflow at "+width);
 }
 return "Five presets, live link, both interventions, transport, treatments, resizing and controls passed";
}

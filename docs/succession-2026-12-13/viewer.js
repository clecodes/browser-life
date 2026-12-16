// playwright-cli run-code --filename=docs/succession-2026-12-13/viewer.js
async page=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const by=id=>page.locator("#"+id), click=id=>by(id).click({timeout:8000});
  const choose=(id,x)=>by(id).selectOption(String(x));
  function check(x,hint) {if(!x)throw Error(hint)}
  const label=async(id,s)=>check((await by(id).textContent()).includes(s),id+" missing "+s);
  async function score(a,b){
    const counts=await by("scores").locator("strong").allTextContents();
    check(counts.join(",")===[a,b].join(","),"expected "+[a,b]+" got "+counts);
  }
  await choose("example","family");
  for(const width of [320,375,650,750,900,1080,1440]){
    await page.setViewportSize({width,height:1010});
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
      [...document.querySelectorAll("button, select, input")].every(e=>!e.offsetWidth||e.getBoundingClientRect().right<=innerWidth+1)),"overflow at "+width);
  }
  await label("clock","948");
  await choose("stops",785);
  await click("step");
  await label("clock","786");
  await label("storm","Shear");
  await click("next");
  await label("clock","801");
  await click("prev");
  await label("clock","786");
  await choose("stops",72);
  await label("caption","Temporary adhesion ends");
  await choose("stops",480);
  await label("caption","two active links");
  await click("otherSide");
  await label("caption","Paid joining stays off");
  await click("mainSide");
  await choose("stops",920);
  await click("otherSide");
  await label("clock","920");
  await click("mainSide");
  await choose("stops",1541);
  await label("caption","1,612");
  await click("end");
  await score(19,11);
  await by("seek").fill("20");
  await score(0,0);
  await click("play");
  await page.waitForFunction(()=>document.querySelector("#seek").valueAsNumber>42,null,{timeout:7000});
  await click("play");
  await by("tank").press("ArrowLeft");
  for(const id of ["plus","minus","fit","film","film"])await click(id);
  for(const v of ["full","bits","follow"])await choose("view",v);
  for(const [name,a,b] of [["port",11,12],["loss",2,15],["late",20,11]]){
    await choose("example",name);
    await click("end");
    await score(a,b);
  }
  await by("seed").fill("6");
  await choose("control","revert");
  await click("apply");
  await label("stamp","Seed 6");
  await click("end");
  await score(19,18);
  await click("shared");
  await choose("water",173);
  await choose("control","transient");
  await click("apply");
  await label("otherSide","One use");
  await click("end");
  await label("clock","2,400 / 2,400");
  for(const [x,s] of [["genes","47.4%"],["conditions","1,270"],["yield","3,920"],["building","561"]]){
    await choose("metric",x);
    await label("chart",s);
  }
  await click("help");await click("close");
  await choose("example","family");
  check(await by("error").isHidden()&&!errors.length,"page errors "+errors);
  return "Passed four cases, two custom runs, replays, comparison switches, charts, controls and seven screen widths.";
}

async page=>{
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 const by=id=>page.locator("#"+id),click=id=>by(id).click({timeout:6500}),choose=(id,value)=>by(id).selectOption(String(value));
 function check(cond,hint){if(!cond)throw Error(hint)}
 const has=async(id,value)=>check((await by(id).textContent()).includes(value),"Missing "+value+" on "+id);
 const decision=async text=>check((await page.locator("#policy td.live").textContent())===text,"Expected "+text);
 const score=async text=>check((await page.locator("#scores strong").allTextContents()).join("/")==text,"Expected total "+text);
 await choose("example","decision");
 for(const width of [320,375,675,768,910,1090,1440]){
  await page.setViewportSize({width,height:1010});
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
   [...document.querySelectorAll("button,select,input")].every(e=>!e.offsetWidth||e.getBoundingClientRect().right<=innerWidth+1)),"Overflow at "+width)
 }
 await has("clock","719");await decision("Offer");
 await click("prev");await has("clock","672");await decision("Refuse");
 await click("next");await has("clock","719");
 await choose("stops",801);await click("step");await has("clock","802");
 await click("otherSide");await has("clock","802");await click("mainSide");
 await choose("example","single");await has("clock","567");await decision("Offer");
 await click("otherSide");await decision("Refuse");await has("caption","opposite");
 await click("end");await score("21/3");
 await choose("example","move");await has("clock","2,184");await decision("Redirect");
 await choose("example","brace");await has("clock","1,844");await decision("Brace");
 await choose("example","release");await decision("Dissolve");
 await choose("example","loss");await score("13/18");
 await by("seek").fill("20");await click("play");await page.waitForFunction(()=>document.querySelector("#seek").valueAsNumber>34,null,{timeout:5000});await click("play");
 for(const id of ["plus","minus","fit","film","film"])await click(id);
 await by("tank").press("ArrowRight");await choose("view","full");
 await by("seed").fill("29");await choose("control","single");await click("apply");await has("clock","626");
 await choose("water","reverse");await choose("control","invert");await click("apply");await choose("stops",1200);await has("caption","Mutations stop");
 await click("otherSide");await has("clock","1,200");
 for(const [id,value] of [["cross","2,225"],["transfer","990"],["fork","1,450"],["main","2,877"]]){
  await choose("metric",id);await has("chart",value)
 }
 await click("help");await click("close");await choose("example","decision");
 check(await by("error").isHidden()&&!errors.length,"Errors: "+errors);
 return "Six stories, four charts, two custom runs, controls, playback, seven widths passed.";
}

(()=>{
 const $=id=>document.getElementById(id)
 const menu=$('contents'),toggle=$('chapters')
 function open(on){menu.hidden=!on;toggle.setAttribute('aria-expanded',String(on))}
 toggle.onclick=()=>open(menu.hidden)
 document.addEventListener('click',e=>{if(!toggle.contains(e.target))open(false)})
 document.addEventListener('focusin',e=>{if(!menu.contains(e.target)&&e.target!==toggle)open(false)})
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){open(false);toggle.focus()}})
 const chapters=[...document.querySelectorAll('.chapter')]
 function scroll(){
  const section=chapters.findLast(x=>x.getBoundingClientRect().top<innerHeight*.42)
  $('current').textContent=section?.querySelector('h2').textContent??''
  const start=$('story').offsetTop
  $('progress').style.transform='scaleX('+Math.min(1,Math.max(0,(scrollY-start+58)/(document.body.scrollHeight-innerHeight-start+58)))+')'
 }
 addEventListener('scroll',scroll,{passive:true});addEventListener('resize',scroll);scroll()
 const stops=[...document.querySelectorAll('[data-date]')]
 for(const b of stops)b.onclick=()=>{
  const n=b.dataset.date
  for(const option of stops)option.setAttribute('aria-pressed',String(option===b))
  $('exposure').src='media/305-'+n+'.jpg'
  $('exposure').alt='Gape tank 305 on day '+n
  $('frameTitle').textContent='Day '+n+' · '+(n==='343'?'No residents left':n==='200'?'Both forms present':'Tank 305')
 }
 const videos=[...document.querySelectorAll('video')]
 const watch=new IntersectionObserver(entries=>{for(const e of entries)if(!e.isIntersecting)e.target.pause()})
 for(const v of videos){
  watch.observe(v)
  v.onplay=()=>videos.forEach(other=>{if(other!==v)other.pause()})
 }
 document.addEventListener('toggle',e=>{if(!e.target.open)e.target.querySelectorAll('video').forEach(v=>v.pause())},true)
})()
document.getElementById('to808').onclick=()=>{
 document.querySelector('#stay button:last-child').click()
 const slider=document.getElementById('day')
 slider.value='470'
 slider.dispatchEvent(new Event('input'))
 slider.focus({preventScroll:true})
 document.querySelector('.plot svg').scrollIntoView({block:'center'})
}

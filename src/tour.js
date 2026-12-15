// Recorrido interactivo: resalta partes reales de la pantalla y explica cada paso.
// Pasos: {target: selector o función, title, text, before?: () => void, action?: [texto, () => void]}
import {el} from './ui.js';

let active=null;

function find(step){
 let t=null;
 try{t=typeof step.target==='function'?step.target():step.target instanceof Element?step.target:step.target?document.querySelector(step.target):null}catch{t=null}
 return t&&t.getClientRects().length?t:null;
}

export function stopTour(){active?.close()}

export function startTour(steps,{onEnd}={}){
 stopTour();
 let i=0;
 const shade=el('div',null,'tour-shade'),spot=el('div',null,'tour-spot'),pop=el('div',null,'tour-pop');
 pop.setAttribute('role','dialog');pop.setAttribute('aria-modal','false');pop.setAttribute('aria-labelledby','tour-title');
 const count=el('small',null,'tour-count'),title=el('h3',null,'tour-title'),text=el('p',null,'tour-text');title.id='tour-title';title.tabIndex=-1;
 const extra=el('div',null,'tour-extra');
 const nav=el('div',null,'tour-nav');
 const prev=el('button','← Anterior','tour-prev'),next=el('button','Siguiente →','primary tour-next'),skip=el('button','Salir de la guía','link-button tour-skip');
 for(const b of [prev,next,skip])b.type='button';
 const bar=el('div',null,'tour-bar'),fill=el('i');bar.append(fill);
 nav.append(prev,next);pop.append(count,bar,title,text,extra,nav,skip);
 document.body.append(shade,spot,pop);
 let target=null,raf=0;
 const lastFocus=document.activeElement;

 function place(){
   const pad=8,vw=innerWidth,vh=innerHeight;
   if(target){
     const r=target.getBoundingClientRect();
     Object.assign(spot.style,{display:'block',top:r.top-pad+'px',left:r.left-pad+'px',width:r.width+pad*2+'px',height:r.height+pad*2+'px'});
     shade.classList.add('with-spot');
     const pw=Math.min(360,vw-24),ph=pop.offsetHeight;
     let top=r.bottom+pad+12,left=Math.min(Math.max(12,r.left),vw-pw-12);
     if(top+ph>vh-12)top=r.top-pad-12-ph;
     if(top<12)top=Math.max(12,Math.min(vh-ph-12,r.bottom+12));
     if(vw<560){top=vh-ph-12;left=12}
     Object.assign(pop.style,{top:top+'px',left:left+'px',width:pw+'px',transform:'none'});
   }else{
     spot.style.display='none';shade.classList.remove('with-spot');
     Object.assign(pop.style,{top:'50%',left:'50%',width:Math.min(420,vw-24)+'px',transform:'translate(-50%,-50%)'});
   }
 }
 const follow=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(place)};

 async function show(n){
   i=n;const s=steps[i];
   try{await s.before?.()}catch{}
   await new Promise(r=>setTimeout(r,s.wait??60));
   target=find(s);
   if(target){
     // En el celular la tarjeta va abajo: el elemento se lleva arriba para que no lo tape.
     const smooth=matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
     if(innerWidth<560)scrollTo({top:scrollY+target.getBoundingClientRect().top-80,behavior:smooth});
     else target.scrollIntoView({block:'center',behavior:smooth});
   }
   count.textContent='Paso '+(i+1)+' de '+steps.length;fill.style.width=Math.round((i+1)*100/steps.length)+'%';
   title.textContent=s.title;text.textContent=s.text;
   extra.replaceChildren();
   if(s.action){const b=el('button',s.action[0],'tour-action');b.type='button';b.onclick=()=>{close();s.action[1]()};extra.append(b)}
   prev.hidden=i===0;next.textContent=i===steps.length-1?'Terminar':'Siguiente →';
   place();setTimeout(place,350);title.focus({preventScroll:true});
 }
 function close(){
   if(!active)return;active=null;
   removeEventListener('resize',follow);removeEventListener('scroll',follow,true);document.removeEventListener('keydown',keys);
   shade.remove();spot.remove();pop.remove();cancelAnimationFrame(raf);
   if(lastFocus?.isConnected)lastFocus.focus?.({preventScroll:true});
   onEnd?.();
 }
 function keys(e){
   if(e.key==='Escape'){e.preventDefault();close()}
   else if(e.key==='ArrowRight'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName))next.click();
   else if(e.key==='ArrowLeft'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)&&i>0)prev.click();
 }
 prev.onclick=()=>show(Math.max(0,i-1));
 next.onclick=()=>i<steps.length-1?show(i+1):close();
 skip.onclick=close;
 addEventListener('resize',follow);addEventListener('scroll',follow,true);document.addEventListener('keydown',keys);
 active={close};
 show(0);
 return active;
}

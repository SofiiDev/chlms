// Auditoría de accesibilidad y diseño adaptable para la vista previa (no se usa en producción).
// Uso en la consola: (await import('./audit.js')).audit()
const parse=c=>{const m=c.match(/rgba?\(([^)]+)\)/);if(!m)return null;const [r,g,b,a=1]=m[1].split(/[ ,/]+/).filter(Boolean).map(Number);return {r,g,b,a}};
const lum=({r,g,b})=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
const ratio=(x,y)=>{const a=lum(x),b=lum(y);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
const blend=(top,under)=>({r:top.r*top.a+under.r*(1-top.a),g:top.g*top.a+under.g*(1-top.a),b:top.b*top.a+under.b*(1-top.a),a:1});
function background(node){
 const layers=[];let image=false;
 for(let n=node;n&&n.nodeType===1;n=n.parentElement){
   const s=getComputedStyle(n);
   if(s.backgroundImage&&s.backgroundImage!=='none'){
     // Degradados: se toma el color más claro y el más oscuro para el peor caso.
     const cols=[...s.backgroundImage.matchAll(/rgba?\([^)]+\)|#[0-9a-f]{3,8}/gi)].map(m=>m[0].startsWith('#')?hex(m[0]):parse(m[0])).filter(Boolean);
     if(cols.length){layers.push({grad:cols});break}
     if(/url\(/.test(s.backgroundImage)){image=true}
   }
   const c=parse(s.backgroundColor);
   if(c&&c.a>0){layers.push(c);if(c.a>=1)break}
 }
 return {layers,image};
}
function hex(h){h=h.slice(1);if(h.length===3)h=[...h].map(x=>x+x).join('');const n=parseInt(h.slice(0,6),16);const a=h.length===8?parseInt(h.slice(6),16)/255:1;return {r:n>>16,g:n>>8&255,b:n&255,a}}
function resolve(layers){
 let base={r:255,g:255,b:255,a:1},cands=[base];
 for(const l of [...layers].reverse()){
   if(l.grad)cands=l.grad.map(g=>g.a<1?blend(g,base):{...g,a:1});
   else cands=cands.map(c=>l.a<1?blend(l,c):l);
 }
 return cands;
}
const visible=e=>{const r=e.getBoundingClientRect();if(!r.width||!r.height)return false;const s=getComputedStyle(e);return s.visibility!=='hidden'&&s.display!=='none'&&+s.opacity>0.05};
const name=e=>(e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(e.className&&typeof e.className==='string'?'.'+e.className.trim().split(/\s+/).slice(0,2).join('.'):''));

export function audit(label='',{target=24}={}){
 const out={label,width:innerWidth,contrast:[],overflow:[],targets:[],names:[],labels:[],alts:[]};
 // Contraste de cada elemento con texto propio.
 const seen=new Set();
 for(const e of document.querySelectorAll('body *')){
   if(!visible(e)||['SCRIPT','STYLE','SVG','PATH','IFRAME','OPTION'].includes(e.tagName))continue;
   const own=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
   if(!own)continue;
   const s=getComputedStyle(e),fg=parse(s.color);if(!fg)continue;
   const {layers,image}=background(e);if(image)continue;
   const size=parseFloat(s.fontSize),bold=+s.fontWeight>=700,large=size>=24||(size>=18.66&&bold);
   const need=large?3:4.5;
   let op=1;for(let n=e;n&&n.nodeType===1;n=n.parentElement)op*=+getComputedStyle(n).opacity;
   const f2={...fg,a:fg.a*op};
   const worst=Math.min(...resolve(layers).map(bg=>ratio(f2.a<1?blend(f2,bg):f2,bg)));
   if(worst<need&&!e.closest('.score-ring,[disabled]')){const key=name(e)+'|'+s.color;if(seen.has(key))continue;seen.add(key);out.contrast.push({el:name(e),text:e.textContent.trim().slice(0,40),ratio:+worst.toFixed(2),need,color:s.color})}
 }
 // Desborde horizontal.
 if(document.documentElement.scrollWidth>innerWidth+1)out.overflow.push({page:document.documentElement.scrollWidth+' > '+innerWidth});
 for(const e of document.querySelectorAll('main *, header *')){
   if(!visible(e))continue;const r=e.getBoundingClientRect();
   if(r.right>innerWidth+2&&!e.closest('.book-scroll,.exam-watermark,.unit-cards,.tabs,.mode-ribbon')){out.overflow.push({el:name(e),right:Math.round(r.right)});if(out.overflow.length>12)break}
 }
 // Tamaño táctil (WCAG 2.5.8: 24 px mínimo; recomendado 44 px en celular).
 for(const e of document.querySelectorAll('button,a[href],input:not([type=hidden]),select,summary,[role=tab]')){
   if(!visible(e))continue;const r=e.getBoundingClientRect();
   if(e.type==='radio'||e.type==='checkbox')continue;
   if(r.height<target-0.5||r.width<24)out.targets.push({el:name(e),size:Math.round(r.width)+'×'+Math.round(r.height),text:(e.textContent||e.value||e.getAttribute('aria-label')||'').trim().slice(0,30)});
 }
 // Nombres accesibles, etiquetas e imágenes.
 for(const e of document.querySelectorAll('button,a[href],[role=button]')){
   if(!visible(e))continue;
   const n=(e.getAttribute('aria-label')||e.textContent||e.title||'').trim();
   if(!n)out.names.push(name(e));
 }
 for(const e of document.querySelectorAll('input:not([type=hidden]),select,textarea')){
   if(!visible(e))continue;
   if(!(e.labels?.length||e.getAttribute('aria-label')||e.getAttribute('aria-labelledby')))out.labels.push(name(e)+'['+(e.name||e.type)+']');
 }
 for(const e of document.querySelectorAll('img')){if(visible(e)&&!e.hasAttribute('alt'))out.alts.push(name(e))}
 const count=Object.fromEntries(Object.entries(out).filter(([,v])=>Array.isArray(v)).map(([k,v])=>[k,v.length]));
 return {...out,count};
}

// Todo lo que se sale del ancho de la pantalla o tiene scroll lateral propio.
export function sideways(label=''){
 const out=[];const W=document.documentElement.clientWidth;
 for(const e of document.querySelectorAll('body *')){
   if(!visible(e)||e.closest('.exam-watermark,svg,iframe'))continue;
   const r=e.getBoundingClientRect(),s=getComputedStyle(e);
   if(s.position==='fixed'&&e.closest('.preview-bar'))continue;
   let clipped=false;for(let n=e.parentElement;n&&n!==document.body;n=n.parentElement){const o=getComputedStyle(n).overflowX;if(o==='hidden'||o==='clip'){const pr=n.getBoundingClientRect();if(pr.right<=W+1){clipped=true;break}}}
   if(r.right>W+1&&!clipped)out.push({el:name(e),right:Math.round(r.right),why:'se sale'});
   if(['auto','scroll'].includes(s.overflowX)&&e.scrollWidth>e.clientWidth+1)out.push({el:name(e),why:'scroll lateral '+e.scrollWidth+'>'+e.clientWidth});
 }
 const seen=new Set();return {label,items:out.filter(o=>{const k=o.el+o.why;if(seen.has(k))return false;seen.add(k);return true}).slice(0,15)};
}

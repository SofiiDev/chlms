// Utilidades de interfaz compartidas por todas las pantallas del campus.
const status=document.querySelector('#status');

import {icon} from './icons.js';

// Símbolos que se dibujan como íconos SVG cuando un texto empieza con ellos (no se muestran emojis).
const PREFIX=[['👩‍🏫','teacher'],['🧪','flask'],['👁','eye'],['🔓','unlock'],['🔒','lock'],['📎','clip'],['📄','doc'],['📕','doc'],['📘','doc'],['📗','doc'],['📙','doc'],['📊','slides'],
 ['✕','x'],['✗','x'],['✓✗','truefalse'],['✓','check'],['✅','checkcircle'],['⏳','hourglass'],['⏰','clock'],['⚠','alert'],['📅','calendar'],['✎','pencil'],['☐','todo'],['🕒','clock'],
 ['⏱','timer'],['🎲','shuffle'],['🎓','grad'],['☰','list'],['💡','idea'],['❝','quote'],['🖼','image'],['🔗','link'],['✨','sparkles'],['🗑','trash'],['☆','star'],['★','star'],
 ['⛶','expand'],['⬇','download'],['📌','pin'],['📥','inbox'],['📝','exam'],['🔔','bell'],['✉','mail'],['🔊','volume'],['🔇','mute'],['❚❚','pause'],['▶','play'],['▷','video'],
 ['⚡','zap'],['⚑','flag'],['✦','spark'],['✺','sun'],['◧','split'],['▤','lesson'],['▧','doc'],['▦','exam'],['◉','radio'],['◇','diamond'],['◆','diamond'],['❏','cards'],['☑','checkbox'],['▭','section'],['▥','columns'],['▸','chevron'],['🏢','building'],['👥','users'],['🔍','search'],['➕','plus'],['🧭','compass']];
const EXACT={'H':'heading','¶':'para','—':'divider','▁':'blank'};
function glyph(text){
 if(EXACT[text])return [EXACT[text],''];
 for(const [g,name] of PREFIX)if(text.startsWith(g)){const rest=text.slice(g.length).replace(/^️/,'');if(!rest||rest[0]===' ')return [name,rest.trim()]}
 return null;
}
// Pone un texto en un nodo; si empieza con uno de los símbolos, lo reemplaza por su ícono.
export function label(node,text){
 const g=text==null?null:glyph(String(text));
 if(!g){node.textContent=text??'';node.classList?.remove('ico-only');return node}
 const i=icon(g[0],{size:'1.15em'});i.classList.add('ui-ico');node.replaceChildren(i);
 if(g[1])node.append(' '+g[1]);node.classList.toggle('ico-only',!g[1]);
 return node;
}
// Para textos que no admiten íconos (opciones de listas, títulos): se quita el símbolo.
export const plain=text=>{const g=text==null?null:glyph(String(text));return g?g[1]:text};
export function el(tag,text,cls){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null){if(tag==='option'||tag==='title')n.textContent=plain(text);else label(n,text)}return n}
export function box(...nodes){const n=el('section');n.append(...nodes);return n}
export function card(...nodes){const c=box(...nodes);c.className='card';return c}
export function fold(label,child,open=false){const d=el('details');d.open=open;d.append(el('summary',label),child);return d}
let timer;
export function message(text){
 clearTimeout(timer);status.textContent=text;status.className=text?'notice':'';
 if(text)timer=setTimeout(()=>message(''),6000);
}
export async function read(query){const {data,error}=await query;if(error)throw error;return data}
export async function action(work,button){
 message('');button.disabled=true;
 try{await work()}catch(e){message(e.message||'No se pudo completar la operación.')}finally{button.disabled=false}
}
export function btn(text,work,cls){const b=el('button',text,cls);b.type='button';b.onclick=()=>action(work,b);return b}

export function field(name,title,type='text',value='',options={}){
 const tag=type==='textarea'?'textarea':type==='select'?'select':'input';
 const l=el('label',type==='checkbox'?null:title),i=el(tag);
 if(tag==='input')i.type=type;
 if(options.choices)for(const [v,t] of options.choices){const o=el('option',t);o.value=v;i.append(o)}
 i.name=name;
 if(type==='checkbox'){l.className='check';i.checked=!!value;l.append(i,document.createTextNode(title));return l}
 i.required=options.required!==false&&type!=='file';
 if(type!=='file')i.value=value??'';
 for(const k of ['maxLength','min','max','autocomplete','accept','placeholder','step','multiple'])if(options[k]!==undefined)i[k]=options[k];
 if(options.hint){l.append(i,el('small',options.hint,'hint'));return l}
 l.append(i);return l;
}
export function form(title,fields,label,save){
 const f=el('form'),b=el('button',label);b.type='submit';if(title)f.append(el('h3',title));f.append(...fields,b);
 f.onsubmit=e=>{
   e.preventDefault();
   const data=new FormData(f),values={};
   for(const [k,v] of data.entries())values[k]=k in values?[].concat(values[k],v):v;
   for(const box of f.querySelectorAll('input[type=checkbox]'))values[box.name]=box.checked;
   action(()=>save(values,e.submitter,f),b);
 };
 return f;
}

export const dateTime=d=>d?new Date(d).toLocaleString('es-AR',{dateStyle:'medium',timeStyle:'short'}):'';
export const dateOnly=d=>d?new Date(d).toLocaleDateString('es-AR',{weekday:'short',day:'numeric',month:'short'}):'';
export function localInput(date){if(!date)return '';const d=new Date(date);return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
export const toIso=v=>v?new Date(v).toISOString():null;
export function relative(date){
 const diff=Date.parse(date)-Date.now(),days=Math.round(diff/86400000);
 if(Math.abs(diff)<3600000)return diff>0?'en menos de una hora':'hace un rato';
 if(days===0)return diff>0?'hoy':'hoy';
 if(days===1)return 'mañana';if(days===-1)return 'ayer';
 return days>0?'en '+days+' días':'hace '+(-days)+' días';
}

// Windows a veces no informa el tipo de los .docx o .pdf: se deduce por la extensión.
const mime={pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',ppt:'application/vnd.ms-powerpoint',
 pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',zip:'application/zip',txt:'text/plain',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif'};
/** Sube un archivo al almacenamiento y devuelve su ruta. */
export async function upload(db,bucket,folder,file,maxMb){
 if(!file||!file.size)return null;
 if(file.size>maxMb*1048576)throw Error('El archivo supera '+maxMb+' MB.');
 const ext=(file.name.split('.').pop()||'bin').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,8);
 const safe=file.name.replace(/\.[^.]*$/,'').normalize('NFD').replace(/[^\w-]+/g,'-').slice(0,60)||'archivo';
 const path=folder+'/'+crypto.randomUUID().slice(0,8)+'-'+safe+'.'+ext;
 await read(db.storage.from(bucket).upload(path,file,{contentType:file.type||mime[ext]||'application/octet-stream'}));
 return path;
}
/** Firma varias rutas de una vez. Devuelve Map ruta → URL temporal. */
export async function signed(db,bucket,paths){
 const list=[...new Set(paths.filter(Boolean))];
 if(!list.length)return new Map();
 const rows=await read(db.storage.from(bucket).createSignedUrls(list,3600));
 return new Map(rows.filter(r=>r.signedUrl).map(r=>[r.path,r.signedUrl]));
}
export function fileName(path){return (path||'').split('/').pop().replace(/^[0-9a-f]{8}-/,'')}

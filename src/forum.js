// Foro del curso con hilos, respuestas y temas destacados.
// ctx = {db, user, course, teacher, preview, refresh()}
import {el,box,card,fold,btn,field,form,read,dateTime,relative} from './ui.js';

const PAGE=20;
const nameKey='campus-name';
const savedName=()=>localStorage.getItem(nameKey)||'';
let openThread=null;

function initials(name){return name.split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join('')||'?'}
function avatar(name){const a=el('span',initials(name),'avatar');a.style.setProperty('--h',[...name].reduce((s,c)=>s+c.charCodeAt(0),0)%360);return a}

function postForm(ctx,parent){
 const fields=[field('author_name','Tu nombre','text',savedName(),{maxLength:100}),field('body',parent?'Tu respuesta':'Mensaje','textarea','',{maxLength:3000})];
 if(!parent)fields.unshift(field('topic','Título del tema','text','',{maxLength:120,placeholder:'¿Sobre qué querés conversar?'}));
 return form(parent?'':'Nuevo tema',fields,parent?'Responder':'Publicar tema',async v=>{
   localStorage.setItem(nameKey,v.author_name);
   const body=parent?v.body:('**'+v.topic.trim()+'**\n'+v.body);
   const row={course_id:ctx.course.id,author_name:v.author_name,body,parent_id:parent?.id??null};
   if(ctx.preview)ctx.preview.posts.unshift({...row,id:crypto.randomUUID(),author_id:ctx.user.id,created_at:new Date().toISOString(),pinned:false});
   else await read(ctx.db.from('posts').insert(row));
   openThread=parent?.id??null;await ctx.refresh();
 });
}
function split(body){const m=body.match(/^\*\*(.+?)\*\*\n?([\s\S]*)$/);return m?{topic:m[1],text:m[2]}:{topic:null,text:body}}

function message(ctx,p,isReply){
 const m=el('article',null,'post'+(isReply?' reply':'')+(p.pinned?' pinned':''));
 const head=el('div',null,'post-head'),{topic,text}=split(p.body);
 const who=el('strong',p.author_name);if(p.author_id&&p.author_id===ctx.course.owner_id)who.append(el('span','Docente','author-badge'));
 head.append(avatar(p.author_name),box(who,el('small',dateTime(p.created_at)+' · '+relative(p.created_at))));
 if(p.pinned)head.append(el('span','📌 Destacado','status-chip approved'));
 m.append(head);
 if(topic&&!isReply)m.append(el('h3',topic));
 m.append(el('p',text));
 const tools=el('div',null,'post-tools');
 if(ctx.teacher&&!isReply&&!ctx.preview)tools.append(btn(p.pinned?'Quitar destacado':'Destacar',async()=>{await read(ctx.db.from('posts').update({pinned:!p.pinned}).eq('id',p.id));await ctx.refresh()},'link-button'));
 if((ctx.teacher||p.author_id===ctx.user.id)&&!ctx.preview)tools.append(btn('Eliminar',async()=>{if(!confirm('¿Eliminar este mensaje'+(isReply?'':' y sus respuestas')+'?'))return;await read(ctx.db.from('posts').delete().eq('id',p.id));await ctx.refresh()},'link-button danger'));
 if(tools.children.length)m.append(tools);
 return m;
}

export async function forumView(ctx){
 const wrap=box(),list=box();
 const intro=el('div',null,'forum-intro');
 intro.append(el('p','Un espacio para consultas y debates del curso. Lo ve todo el grupo.','muted'));
 wrap.append(intro,fold('＋ Nuevo tema',postForm(ctx,null)),list);
 async function page(offset){
   let topics=await read(ctx.db.from('posts').select('*').eq('course_id',ctx.course.id).is('parent_id',null).order('pinned',{ascending:false}).order('created_at',{ascending:false}).range(offset,offset+PAGE-1));
   const local=ctx.preview?.posts||[];
   if(!offset)topics=[...local.filter(p=>!p.parent_id),...topics];
   const ids=topics.map(t=>t.id);
   const replies=ids.length?await read(ctx.db.from('posts').select('*').in('parent_id',ids).order('created_at')):[];
   const all=[...replies,...local.filter(p=>p.parent_id)];
   list.replaceChildren();
   if(!topics.length)list.append(card(el('h3','Todavía no hay temas'),el('p','Abrí el primero: una pregunta, un recurso útil o una presentación.','muted')));
   for(const t of topics){
     const answers=all.filter(r=>r.parent_id===t.id);
     const thread=el('details',null,'thread');thread.open=openThread===t.id;
     const sum=el('summary');const {topic,text}=split(t.body);
     sum.append(avatar(t.author_name),box(el('strong',topic||text.slice(0,90)),el('small',t.author_name+(t.author_id&&t.author_id===ctx.course.owner_id?' · Docente':'')+' · '+relative(t.created_at))),el('span',answers.length+(answers.length===1?' respuesta':' respuestas'),'reply-count'));
     if(t.pinned)sum.classList.add('pinned');
     thread.append(sum,message(ctx,t,false),...answers.map(r=>message(ctx,r,true)),postForm(ctx,t));
     thread.ontoggle=()=>{if(thread.open)openThread=t.id};
     list.append(thread);
   }
   const nav=el('div',null,'lesson-nav');
   if(offset)nav.append(btn('← Más recientes',()=>page(offset-PAGE)));
   if(topics.length>=PAGE)nav.append(btn('Anteriores →',()=>page(offset+PAGE)));
   if(nav.children.length)list.append(nav);
 }
 await page(0);
 return wrap;
}

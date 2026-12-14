// Supabase simulado para la vista previa: base de datos en memoria (guardada en localStorage),
// usuarios de prueba, funciones RPC y almacenamiento. NO se usa en producción.
import {seed,USERS} from './seed.js';

const KEY='chlms-preview-db';
const load=()=>{try{return JSON.parse(localStorage.getItem(KEY))}catch{return null}};
let data=load()||seed();
const save=()=>localStorage.setItem(KEY,JSON.stringify(data));
save();
export function resetPreview(){localStorage.removeItem(KEY);data=seed();save()}

const role=new URLSearchParams(location.search).get('as')||'docente';
const me=USERS[role]||USERS.docente;
const uid=()=>me.id;
const wait=(ms=120)=>new Promise(r=>setTimeout(r,ms));
const ok=d=>({data:d,error:null});
const fail=m=>({data:null,error:{message:m}});
const now=()=>new Date().toISOString();
const teaches=cid=>data.courses.some(c=>c.id===cid&&c.owner_id===uid());
const inCourse=cid=>teaches(cid)||data.enrolments.some(e=>e.course_id===cid&&e.student_id===uid());
const listeners=[];

const defaults={
 courses:()=>({id:crypto.randomUUID(),owner_id:uid(),summary:'',created_at:now(),sequential:false,passing_score:60,module_order:[],unit_dates:{}}),
 enrolments:()=>({student_id:uid(),enrolled_at:now()}),
 activities:()=>({id:crypto.randomUUID(),created_at:now(),module:'General',body:'',accepts_files:false}),
 submissions:()=>({student_id:uid(),submitted_at:now(),grade:null,feedback:null,file_path:null}),
 completions:()=>({student_id:uid(),score:null}),
 posts:()=>({id:crypto.randomUUID(),author_id:uid(),created_at:now(),pinned:false,parent_id:null}),
 calendar_events:()=>({id:crypto.randomUUID(),author_id:uid(),created_at:now(),notes:'',private:true}),
 messages:()=>({id:crypto.randomUUID(),sender_id:uid(),created_at:now(),read_at:null}),
 teachers:()=>({})
};
// Reglas de lectura mínimas, equivalentes a las políticas RLS.
function visible(table,row){
 switch(table){
   case 'teachers':return row.user_id===uid();
   case 'enrolments':return row.student_id===uid()||teaches(row.course_id);
   case 'activities':return inCourse(row.course_id);
   case 'submissions':case 'completions':{const a=data.activities.find(x=>x.id===row.activity_id);return row.student_id===uid()||(a&&teaches(a.course_id))}
   case 'posts':return inCourse(row.course_id);
   case 'calendar_events':return inCourse(row.course_id)&&(!row.private||row.author_id===uid());
   case 'messages':return row.student_id===uid()||teaches(row.course_id);
   default:return true;
 }
}
const get=(row,path)=>path.split('.').reduce((v,k)=>v?.[k],row);

class Query{
 constructor(table){this.table=table;this.filters=[];this.sorts=[];this.op='select';this.join=null}
 select(cols=''){if(this.op!=='select')this.returning=true;if(/activities!inner/.test(cols))this.join='activities';return this}
 insert(rows){this.op='insert';this.rows=Array.isArray(rows)?rows:[rows];return this}
 update(values){this.op='update';this.values=values;return this}
 delete(){this.op='delete';return this}
 eq(c,v){this.filters.push(r=>get(r,c)===v);return this}
 neq(c,v){this.filters.push(r=>get(r,c)!==v);return this}
 is(c,v){this.filters.push(r=>(get(r,c)??null)===v);return this}
 in(c,list){this.filters.push(r=>list.includes(get(r,c)));return this}
 order(c,{ascending=true}={}){this.sorts.push([c,ascending]);return this}
 range(a,b){this.from=a;this.to=b;return this}
 limit(n){this.max=n;return this}
 single(){this.one=true;return this}
 then(res,rej){return this.run().then(res,rej)}
 rowsOf(){
   let rows=(data[this.table]||[]).filter(r=>visible(this.table,r));
   if(this.join)rows=rows.map(r=>({...r,activities:data.activities.find(a=>a.id===r.activity_id)})).filter(r=>r.activities);
   return rows.filter(r=>this.filters.every(f=>f(r)));
 }
 async run(){
   await wait();
   const t=this.table;
   if(this.op==='insert'){
     const out=[];
     for(const r of this.rows){
       const row={...defaults[t](),...r};
       if(t==='submissions'&&data.submissions.some(s=>s.activity_id===row.activity_id&&s.student_id===row.student_id))return fail('Ya entregaste esta tarea.');
       if(t==='enrolments'&&data.enrolments.some(e=>e.course_id===row.course_id&&e.student_id===row.student_id))return fail('Ya estás inscripto.');
       if(t==='completions'){if(data.completions.some(c=>c.activity_id===row.activity_id&&c.student_id===row.student_id))return fail('Ya estaba completada.')}
       data[t].push(row);out.push(row);
       if(t==='messages')for(const l of listeners)setTimeout(()=>l({new:row}),30);
     }
     save();return ok(this.returning?(this.one?out[0]:out):null);
   }
   if(this.op==='update'){
     const rows=this.rowsOf();
     for(const r of rows){const real=data[t].find(x=>x===r||(x.id&&x.id===r.id)||(x.activity_id===r.activity_id&&x.student_id===r.student_id&&!x.id));Object.assign(real,this.values)}
     save();return ok(null);
   }
   if(this.op==='delete'){
     const gone=new Set(this.rowsOf().map(r=>r.id));
     data[t]=data[t].filter(r=>!gone.has(r.id)&&!(t==='posts'&&gone.has(r.parent_id)));save();return ok(null);
   }
   let rows=this.rowsOf();
   for(const [c,asc] of [...this.sorts].reverse())rows=[...rows].sort((a,b)=>{const x=get(a,c),y=get(b,c);return (x>y?1:x<y?-1:0)*(asc?1:-1)});
   if(this.from!=null)rows=rows.slice(this.from,this.to+1);
   if(this.max)rows=rows.slice(0,this.max);
   if(this.one)return rows[0]?ok(structuredClone(rows[0])):fail('No encontrado');
   return ok(structuredClone(rows));
 }
}

const rpc={
 publish_test({cid,unit_name,heading,instructions,mode,items}){
   if(!teaches(cid))return fail('Permiso inválido');
   const id=crypto.randomUUID();
   data.activities.push({...defaults.activities(),id,course_id:cid,module:unit_name,title:heading,body:instructions,kind:mode,questions:items.map(({prompt,options,image})=>({prompt,options,...(image?{image}:{})}))});
   data.answer_keys[id]=items.map(({correct,explanation})=>({correct,explanation}));
   return ok(id);
 },
 publish_drill(args){const r=rpc.publish_test({...args,mode:'exercise'});data.activities.find(a=>a.id===r.data).exercise_mode=args.style;return r},
 check_drill({aid,step_no,choice}){return ok(data.answer_keys[aid]?.[step_no]?.correct===choice)},
 evaluate_test({aid,responses,display_name}){
   const a=data.activities.find(x=>x.id===aid),keys=data.answer_keys[aid];
   const feedback=keys.map((k,i)=>({ok:responses[i]===k.correct,text:k.explanation}));
   const score=Math.round(100*feedback.filter(f=>f.ok).length/keys.length);
   if(!teaches(a.course_id)){
     if(a.kind==='exam'){
       if(data.submissions.some(s=>s.activity_id===aid&&s.student_id===uid()))return fail('Este examen ya fue entregado');
       data.submissions.push({...defaults.submissions(),activity_id:aid,student_name:display_name,answer:responses.map((r,i)=>(i+1)+'. '+a.questions[i].options[r]).join('\n'),grade:score,feedback:feedback.filter(f=>f.ok).length+' de '+keys.length+' respuestas correctas.'});
     }
     const c=data.completions.find(x=>x.activity_id===aid&&x.student_id===uid());
     if(c)c.score=Math.max(c.score??0,score);else data.completions.push({activity_id:aid,student_id:uid(),score});
     save();
   }
   return ok({score,feedback});
 },
 course_roster({cid}){
   if(!teaches(cid))return ok([]);
   return ok(data.enrolments.filter(e=>e.course_id===cid).map(e=>({student_id:e.student_id,email:Object.values(USERS).find(u=>u.id===e.student_id)?.email||data.extraUsers?.[e.student_id]||'estudiante',enrolled_at:e.enrolled_at})).sort((a,b)=>a.email.localeCompare(b.email)));
 }
};

const blobs=new Map();
function storage(bucket){
 return {
   async upload(path,file){await wait(200);blobs.set(bucket+'/'+path,URL.createObjectURL(file));return ok({path})},
   async createSignedUrl(path){return ok({signedUrl:blobs.get(bucket+'/'+path)||data.files?.[path]||'#'})},
   async createSignedUrls(paths){return ok(paths.map(p=>({path:p,signedUrl:blobs.get(bucket+'/'+p)||data.files?.[p]||null})))}
 };
}

export function createClient(){
 return {
   from:t=>new Query(t),
   rpc:async(name,args)=>{await wait(150);return rpc[name]?rpc[name](args):fail('RPC desconocida: '+name)},
   storage:{from:storage},
   auth:{
     onAuthStateChange(cb){setTimeout(()=>cb('INITIAL_SESSION',{user:{id:me.id,email:me.email}}),0);return {data:{subscription:{unsubscribe(){}}}}},
     async signOut(){location.search='';return ok(null)},
     async signInWithPassword(){return ok(null)},async signUp(){return ok({session:null})}
   },
   channel(){const ch={on(_e,_f,cb){ch.cb=cb;listeners.push(cb);return ch},subscribe(){return ch}};return ch},
   removeChannel(ch){const i=listeners.indexOf(ch.cb);if(i>=0)listeners.splice(i,1)}
 };
}

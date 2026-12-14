// Reglas de avance por unidades. Sin dependencias: se usa en el aula, en el panel de calificaciones y en la vista previa.

export const gradable=kind=>['exercise','practice','exam','assignment'].includes(kind);
export const readable=kind=>['lesson','video','resource','cards'].includes(kind);

/** Unidades en el orden configurado por el docente; las que no figuran van al final por orden de creación. */
export function unitOrder(course,items){
 const seen=[...new Set(items.map(a=>a.module))];
 const fixed=(course.module_order||[]).filter(m=>seen.includes(m));
 return [...fixed,...seen.filter(m=>!fixed.includes(m))];
}

/**
 * Calcula el estado de cada unidad para un estudiante.
 * record: {done:Set<id>, scores:Map<id,number|null>}  — score null = entregado, falta corregir.
 * Estados: approved, progress (faltan actividades), grading (falta corrección), failed (promedio bajo), locked.
 */
export function standing(course,items,record,{pendingPasses=false,now=Date.now()}={}){
 const pass=course.passing_score??60,dates=course.unit_dates||{};
 const units=unitOrder(course,items).map(name=>{
   const list=items.filter(a=>a.module===name);
   const done=list.filter(a=>record.done.has(a.id)).length;
   const marks=list.filter(a=>gradable(a.kind)&&record.done.has(a.id)).map(a=>record.scores.get(a.id));
   const known=marks.filter(m=>m!=null);
   const average=known.length?Math.round(known.reduce((s,m)=>s+m,0)/known.length):null;
   const waiting=!pendingPasses&&marks.some(m=>m==null);
   // Las actividades programadas para más adelante todavía no cuentan para aprobar.
   const status=done<list.filter(a=>!a.available_at||Date.parse(a.available_at)<=now).length?'progress':waiting?'grading':average!=null&&average<pass?'failed':'approved';
   const opensAt=dates[name]?Date.parse(dates[name]):null;
   return {name,items:list,done,total:list.length,average,status,opensAt};
 });
 // blocker: primera unidad anterior sin aprobar (con su estado real) que impide avanzar.
 let blocker=null;
 for(const u of units){
   u.state=u.status;
   u.waiting=u.opensAt!=null&&u.opensAt>now;
   u.blockedBy=course.sequential?blocker:null;
   u.locked=!!u.blockedBy||u.waiting;
   if(u.locked)u.status=u.waiting&&!u.blockedBy?'scheduled':'locked';
   if(u.status!=='approved'&&!blocker)blocker=u;
 }
 const scheduled=items.filter(a=>a.available_at&&Date.parse(a.available_at)>now);
 const locked=new Set([...units.filter(u=>u.locked).flatMap(u=>u.items.map(a=>a.id)),...scheduled.map(a=>a.id)]);
 // Avance paso a paso: no se abre una actividad hasta completar la anterior (entregar, terminar el ejercicio, etc.).
 const stepBlock=new Map();
 if(course.step_lock!==false){
   let first=null;
   for(const a of units.flatMap(u=>u.items)){
     if(locked.has(a.id))continue;
     if(first){locked.add(a.id);stepBlock.set(a.id,first);continue}
     if(!record.done.has(a.id))first=a;
   }
 }
 const graded=units.map(u=>u.average).filter(x=>x!=null);
 const overall=graded.length?Math.round(graded.reduce((s,x)=>s+x,0)/graded.length):null;
 return {units,locked,overall,pass,stepBlock};
}

export const statusText={approved:'Aprobada',progress:'En curso',grading:'Por corregir',failed:'A recuperar',locked:'Bloqueada',scheduled:'Programada'};

/** Lección para repasar: la elegida por el docente o el último material anterior de la misma unidad. */
export function reviewFor(a,ordered){
 if(a.review_id){const chosen=ordered.find(x=>x.id===a.review_id);if(chosen)return chosen}
 const before=ordered.slice(0,ordered.indexOf(a)).reverse();
 return before.find(x=>readable(x.kind)&&x.module===a.module)||before.find(x=>readable(x.kind))||null;
}

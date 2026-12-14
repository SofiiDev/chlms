import {el,box,btn,field,fold,form,localInput,toIso,read,message} from './ui.js';

export function teacherUnits(course,items,standing){
 const order=[...new Set([...(course.module_order||[]),...items.map(a=>a.module)])];
 const byName=new Map(standing.units.map(u=>[u.name,u]));
 return order.map(name=>byName.get(name)||{
   name,items:[],total:0,empty:true,opensAt:Date.parse(course.unit_dates?.[name])||null
 });
}

export function unitEditor({course,db},unit,order,{add,edit,finish}){
 const heading=el('h2','Editar unidad · '+unit.name);heading.tabIndex=-1;
 const root=box(heading);
 const others=order.filter(n=>n!==unit.name);
 const date=course.unit_dates?.[unit.name];
 const save=async(module_order,unit_dates)=>read(db.from('courses').update({module_order,unit_dates}).eq('id',course.id));
 const dates={...course.unit_dates};delete dates[unit.name];
 const inputs=[
   field('name','Nombre de la unidad','text',unit.name,{maxLength:120}),
   field('position','Posición en el curso','select',String(order.indexOf(unit.name)),{choices:order.map((_,i)=>[String(i),String(i+1)+' de '+order.length])}),
   field('opens','Fecha de apertura (opcional)','datetime-local',localInput(date),{required:false})
 ];
 const settings=form('',inputs,'Guardar unidad',async v=>{
   const name=v.name.trim();
   if(!name)throw Error('Escribí un nombre para la unidad.');
   if(others.includes(name))throw Error('Ya existe una unidad con ese nombre.');
   const next=[...others];next.splice(Number(v.position),0,name);
   const at=v.opens===localInput(date)?date:toIso(v.opens);
   const rename=name!==unit.name&&unit.items.length>0;
   const move=(from,to)=>read(db.from('activities').update({module:to}).eq('course_id',course.id).eq('module',from));
   if(rename)await move(unit.name,name);
   try{await save(next,at?{...dates,[name]:at}:dates)}
   catch(error){
     if(rename)await move(name,unit.name);
     throw error;
   }
   message('Unidad guardada.');await finish(unit.items[0]?.id);
 });
 settings.append(btn('Cancelar',()=>finish()));
 root.append(settings,el('h3','Actividades'),btn('＋ Agregar actividad',add,'primary'));
 for(const item of unit.items){
   const line=box(el('span',item.title),btn('Editar actividad',()=>edit(item.id)));
   line.className='unit-activity';root.append(line);
 }
 if(!unit.items.length)root.append(el('p','Todavía no hay actividades en esta unidad.','muted'));
 const warning=unit.items.length?'Se borrarán las actividades de esta unidad ('+unit.items.length+') con sus entregas, notas e intentos. No se puede deshacer.':'Se quitará esta unidad vacía del curso.';
 root.append(fold('Eliminar unidad',box(el('p',warning),btn('Eliminar unidad',async()=>{
   if(prompt(warning+' Para confirmar, escribí el nombre exacto de la unidad «'+unit.name+'».')!==unit.name)return;
   if(unit.items.length)await read(db.from('activities').delete().eq('course_id',course.id).eq('module',unit.name));
   await save(others,dates);
   message('Unidad eliminada.');await finish();
 },'danger-button'))));
 return root;
}

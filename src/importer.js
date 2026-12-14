import {el,btn,fold,read,message} from './ui.js';
import {labels} from './builders.js';
import {planImport,template} from './csv.js';

function download(){
 const link=el('a');
 link.href=URL.createObjectURL(new Blob(['\uFEFF',template],{type:'text/csv;charset=utf-8'}));
 link.download='plantilla-cheap-lms.csv';
 link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

export function importer({course,items,db,done}){
 const area=el('div',null,'csv-import');
 const file=el('input');file.type='file';file.accept='.csv,.tsv,text/csv';
 const pick=el('label','Seleccioná un CSV en UTF-8 · Hasta 2 MB y 500 actividades');pick.append(file);
 const input=el('textarea');input.rows=5;input.placeholder=template;
 const paste=el('label','O pegá las filas desde Excel o Google Sheets, incluidos los encabezados');paste.append(input);
 const preview=el('div');preview.setAttribute('aria-live','polite');
 const actions=el('div',null,'csv-actions');
 const check=btn('Revisar contenido',()=>review(),'primary');
 const reset=btn('Limpiar',()=>{input.value='';file.value='';clear()});
 actions.append(check,reset);
 area.append(el('p','Agregá actividades al final de cada unidad. Si la unidad no existe, se crea al importar. El contenido existente se conserva.'),
   btn('Descargar plantilla CSV',download),
   el('small','Usá una fila por actividad y separá las columnas con punto y coma, comas o tabulaciones. Reemplazá los ejemplos de la plantilla.'),
   el('small','Lección y tarea requieren contenido. Para video o drive, completá enlace con la URL de YouTube o Google Drive. Para tarjetas, escribí frente|reverso por línea en la misma celda.'),
   pick,paste,actions,preview);
 const section=fold('Importar CSV',area);
 function clear(){preview.replaceChildren()}
 function lock(value){for(const field of [file,input,check,reset])field.disabled=value}
 function failure(e){preview.replaceChildren(el('p',e.message,'csv-error'))}
 input.oninput=()=>{file.value='';clear()};
 file.onchange=async()=>{
   clear();
   const selected=file.files[0];
   if(!selected)return;
   input.value='';lock(true);
   try{
     if(selected.size>2*1024*1024)throw Error('El máximo es de 2 MB.');
     input.value=new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer());
     review();
   }catch(e){failure(e instanceof TypeError?Error('No se pudo leer el archivo. Guardalo como CSV UTF-8.'):e)}
   finally{lock(false)}
 };
 function review(){
   clear();
   const source=input.value;
   let plan;
   try{plan=planImport(source,course,items)}catch(e){return failure(e)}
   const {additions,errors,newUnits}=plan;
   if(errors.length){
     preview.append(el('strong','Corregí estas filas antes de importar. No se guardó ningún cambio.','csv-error'));
     const list=el('ul',null,'csv-scroll');
     for(const err of errors)list.append(el('li',err));
     preview.append(list);return;
   }
   const scroll=el('div',null,'csv-scroll');
   const table=el('table');
   const header=table.createTHead().insertRow();
   for(const title of ['Unidad','Tipo','Título','Contenido'])header.append(el('th',title));
   const body=table.createTBody();
   for(const row of additions){
     const tr=body.insertRow();
     const content=[row.body,row.cards?.map(c=>c.front+' → '+c.back).join('\n'),row.resource_id].filter(Boolean).join('\n');
     for(const text of [row.module+(newUnits.has(row.module)?' · Nueva':''),labels[row.kind],row.title,content])tr.insertCell().textContent=text;
   }
   scroll.append(table);
   const save=btn('Confirmar importación',async()=>{
     lock(true);
     let created;
     try{
       const latest=await read(db.from('activities').select('module,title,position').eq('course_id',course.id));
       const current=planImport(source,course,latest);
       if(current.errors.length)throw Error(current.errors[0]+' Volvé a abrir el curso para actualizar los datos.');
       created=await read(db.from('activities').insert(current.additions).select('id'));
     }catch(e){
       preview.append(el('p','No se pudo confirmar la importación. '+e.message,'csv-error'));return;
     }finally{lock(false)}
     reset.click();section.open=false;
     message('Importación lista · '+additions.length+' actividades en «'+course.title+'».');
     await done(created?.[0]?.id);
   },'primary');
   preview.append(el('h3','Vista previa · '+course.title),el('p','Actividades por publicar · '+additions.length+'   /   Unidades nuevas · '+newUnits.size),
     scroll,el('small','Al confirmar, el contenido quedará publicado según las reglas del curso. Agregar actividades puede cambiar el avance y los XP de los alumnos.'),save);
 }
 return section;
}

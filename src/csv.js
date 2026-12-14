import {parseResource} from './resources.js';

const columns=['unidad','tipo','titulo','contenido','enlace'];
export const template=columns.join(';')+'\r\n'+[
 'Introducción;leccion;Bienvenida;"Hoy vamos a definir un objetivo, elegir un plazo y medir el resultado.";',
 'Introducción;tarea;Mi primer objetivo;Escribí tu objetivo en una frase.;',
 'Repaso;tarjetas;Conceptos clave;"Objetivo|Lo que queremos lograr\nPlazo|Tiempo disponible";'
].join('\r\n');
const normalize=s=>s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const kinds=new Map([['leccion','lesson'],['tarea','assignment'],['video','video'],['youtube','video'],['drive','resource'],['material de drive','resource'],['tarjetas','cards']]);

// Los saltos de línea dentro de comillas pertenecen a la misma celda.
function records(input){
 const text=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 if(text.includes('\0'))throw Error('Guardá el archivo como CSV UTF-8.');
 const sep=text.split('\n',1)[0].match(/[,;\t]/)?.[0]||';';
 const rows=[];
 let fields=[],cell='',quoted=false,closed=false,line=1,start=1;
 for(let i=0;i<=text.length;i++){
   const c=text[i]??'\n';
   if(quoted){
     if(c==='"'){
       if(text[i+1]==='"'){cell+='"';i++}
       else{quoted=false;closed=true}
     }else{cell+=c;if(c==='\n')line++}
   }else if(c===sep||c==='\n'){
     fields.push(cell.trim());cell='';closed=false;
     if(fields.length>columns.length)throw Error('Fila '+start+' · Sobran columnas. Revisá las comillas y el separador.');
     if(c==='\n'){
       if(fields.some(Boolean))rows.push({fields,line:start});
       if(rows.length>501)throw Error('El máximo es de 500 actividades por importación.');
       fields=[];start=++line;
     }
   }else if(c==='"'&&!cell&&!closed)quoted=true;
   else if(closed||c==='"')throw Error('Fila '+start+' · Revisá las comillas del campo.');
   else cell+=c;
 }
 if(quoted)throw Error('Fila '+start+' · Faltan comillas de cierre.');
 return rows;
}

function activity({unidad:module,titulo:title,tipo,contenido:body='',enlace=''}){
 if(!module||module.length>120)throw Error('Completá la unidad con hasta 120 caracteres.');
 if(!title||title.length>160)throw Error('Completá el título con hasta 160 caracteres.');
 const kind=kinds.get(normalize(tipo));
 if(!kind)throw Error('Usá leccion, tarea, video, drive o tarjetas como tipo.');
 const row={module,title,kind,body,cards:null,resource_provider:null,resource_id:null,resource_meta:null,video_gate:true};
 if(kind==='video'||kind==='resource'){
   const ref=parseResource(enlace);
   if(ref.resource_provider!==(kind==='video'?'youtube':'drive'))throw Error('El enlace no coincide con el tipo de material.');
   Object.assign(row,ref);
 }else{
   if(enlace)throw Error('La columna enlace solo se usa para video o drive.');
   if(!body)throw Error('Falta el contenido de la actividad.');
   if(kind==='cards'){
     row.cards=body.split('\n').filter(s=>s.trim()).map(s=>{
       const pair=s.split('|').map(x=>x.trim());
       if(pair.length!==2||pair[0].length>300||pair.some(x=>!x||x.length>1000))throw Error('Usá frente|reverso por línea, hasta 300 caracteres al frente y 1000 al reverso.');
       return {front:pair[0],back:pair[1]};
     });
     if(row.cards.length>60)throw Error('El máximo es de 60 tarjetas por actividad.');
     row.body='';
   }
 }
 return row;
}

export function planImport(text,course,items){
 if(new TextEncoder().encode(text).length>2*1024*1024)throw Error('El máximo es de 2 MB.');
 const [head,...rows]=records(text);
 const names=head?.fields.map(normalize)||[];
 if(!columns.slice(0,4).every(c=>names.includes(c))||names.some(c=>!columns.includes(c))||new Set(names).size!==names.length)
   throw Error('Revisá los encabezados. Usá '+columns.join(', ')+'.');
 if(!rows.length)throw Error('Agregá al menos una fila de contenido debajo de los encabezados.');
 const modules=new Set([...(course.module_order||[]),...items.map(a=>a.module)]);
 const key=a=>JSON.stringify([a.module,a.title.trim().toLowerCase()]);
 const used=new Set(items.map(key));
 const additions=[],errors=[],newUnits=new Set();
 // El aula ordena las unidades nuevas según su primera actividad.
 let position=items.reduce((n,a)=>Math.max(n,a.position??0),-1);
 for(const {fields,line} of rows){
   try{
     if(fields.length!==names.length)throw Error('La cantidad de columnas no coincide con el encabezado.');
     const row=activity(Object.fromEntries(names.map((name,i)=>[name,fields[i]])));
     if(used.has(key(row)))throw Error('Ya existe «'+row.title+'» en esta unidad o se repite en el archivo.');
     used.add(key(row));
     if(!modules.has(row.module))newUnits.add(row.module);
     additions.push({...row,course_id:course.id,position:++position});
   }catch(e){errors.push('Fila '+line+' · '+e.message)}
 }
 return {additions,errors,newUnits};
}

// Certificados de aprobación: tarjeta para pedirlo, certificado imprimible y verificación pública.
import {el,box,card,read,btn,form,field,message} from './ui.js';

const longDate=d=>new Date(d).toLocaleDateString('es-AR',{day:'numeric',month:'long',year:'numeric'});
const verifyUrl=code=>location.origin+location.pathname+'?cert='+encodeURIComponent(code);
export const verifyLink=verifyUrl;

/** Tarjeta que aparece cuando el alumno aprobó todas las unidades. */
export function certificateCard(ctx,st,suggestedName=''){
 const {db,course,preview}=ctx;
 const wrap=card(el('span','🎓','cert-card-icon'),el('h3','¡Aprobaste el curso!'),
   el('p','Completaste todas las unidades con un promedio de '+(st.overall??100)+'. Ya podés descargar tu certificado.'));
 wrap.classList.add('cert-card');
 if(preview){wrap.append(el('small','En la vista rápida no se emiten certificados. Probalo con «🧪 Alumno de prueba».','muted'));return wrap}
 const ask=form('',[field('display_name','Nombre completo como aparecerá en el certificado','text',suggestedName,{maxLength:100})],'🎓 Obtener certificado',async v=>{
   const cert=await read(db.rpc('issue_certificate',{cid:course.id,display_name:v.display_name}));
   showCertificate(cert);
 });
 ask.classList.add('cert-ask');
 wrap.append(ask);
 return wrap;
}

/** El certificado ya emitido (si existe), para volver a verlo. */
export async function existingCertificate(db,courseId,userId){
 try{const rows=await read(db.from('certificates').select('*').eq('course_id',courseId).eq('student_id',userId));return rows?.[0]||null}catch{return null}
}

export function certificateSheet(cert){
 const sheet=el('article',null,'certificate');
 sheet.append(
   el('div','Cheap LMS','cert-brand'),
   el('small','Certificado de aprobación','cert-eyebrow'),
   el('p','Se certifica que','cert-line'),
   el('h2',cert.student_name,'cert-name'),
   el('p','aprobó el curso','cert-line'),
   el('h3',cert.course_title,'cert-course'),
   el('p',(cert.grade!=null?'con un promedio final de '+cert.grade+' / 100, ':'')+'el '+longDate(cert.issued_at)+'.','cert-line'),
   el('div',null,'cert-rule'),
   el('small','Código de verificación: '+cert.code,'cert-code'),
   el('small','Verificalo en '+verifyUrl(cert.code),'cert-verify'));
 return sheet;
}

/** Muestra el certificado con opciones para descargarlo (PDF desde la impresión) y compartir la verificación. */
export function showCertificate(cert,{sample=false}={}){
 const dialog=el('dialog',null,'cert-dialog');dialog.setAttribute('aria-label','Certificado de '+cert.course_title);
 const close=btn('✕',()=>dialog.close(),'intro-close');close.setAttribute('aria-label','Cerrar');
 const tools=el('div',null,'cert-tools');
 tools.append(
   btn('⬇ Descargar PDF',()=>{document.body.classList.add('print-cert');print();document.body.classList.remove('print-cert')},'primary'),
   btn('🔗 Copiar enlace de verificación',async()=>{await navigator.clipboard.writeText(verifyUrl(cert.code));message('Enlace copiado.')}));
 tools.append(el('small','Para guardarlo como PDF elegí «Guardar como PDF» en la ventana de impresión.','muted'));
 if(sample){tools.replaceChildren(el('p','Ejemplo con datos de muestra: cada estudiante recibe el suyo con su nombre, su nota final, la fecha y un código propio.','muted'))}
 dialog.append(close,certificateSheet(cert),tools);
 dialog.addEventListener('close',()=>dialog.remove());
 document.body.append(dialog);dialog.showModal();
}

/** Página pública: ?cert=CODIGO */
export async function verifyView(db,code){
 const wrap=box();wrap.className='cert-verify-page';
 let rows=[];
 try{rows=await read(db.rpc('verify_certificate',{cert:code}))}catch(e){rows=[]}
 const cert=rows?.[0];
 if(!cert){
   wrap.append(card(el('span','✗','cert-bad'),el('h2','Certificado no encontrado'),el('p','No existe ningún certificado con el código «'+code+'». Revisá que esté bien escrito.','muted')));
 }else{
   const ok=card(el('span','✓','cert-ok'),el('h2','Certificado válido'),el('p',cert.student_name+' aprobó «'+cert.course_title+'» el '+longDate(cert.issued_at)+(cert.grade!=null?' con '+cert.grade+' / 100':'')+'.'));
   ok.classList.add('cert-valid');
   wrap.append(ok,certificateSheet(cert));
 }
 const home=el('a','Ir al campus','link-button');home.href=location.pathname;
 wrap.append(home);
 return wrap;
}

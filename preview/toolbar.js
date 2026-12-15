// Barra flotante de la vista previa y de la demo pública: cambiar de rol, reiniciar los datos y volver a la presentación.
import {resetPreview} from './mock-supabase.js';
const role=new URLSearchParams(location.search).get('as')||'docente';
const demo=location.pathname.startsWith('/demo');
const SVG='http://www.w3.org/2000/svg';
const PATHS={teacher:['M2 3h20M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3M7 21l5-5 5 5'],student:['M22 10 12 5 2 10l10 5 10-5z','M6 12v5c3 3 9 3 12 0v-5'],reset:['M3 12a9 9 0 1 0 3-6.7L3 8','M3 3v5h5'],back:['M19 12H5M11 19l-7-7 7-7'],building:['M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h3a1 1 0 0 1 1 1v11M2 21h20M8 7h4M8 11h4M8 15h4']};
function ico(name){const s=document.createElementNS(SVG,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');s.classList.add('pb-ico');for(const d of PATHS[name]){const p=document.createElementNS(SVG,'path');p.setAttribute('d',d);s.append(p)}return s}
const bar=document.createElement('div');bar.className='preview-bar';bar.setAttribute('role','region');bar.setAttribute('aria-label','Controles de la demo');
const title=document.createElement('strong');title.textContent=demo?'Demo':'Vista previa';bar.append(title);
if(demo){const back=document.createElement('a');back.href='/';back.append(ico('back'),'Presentación');bar.append(back)}
for(const [k,t,i] of [['docente','Docente','teacher'],['alumno','Alumno','student'],['empresa','Empresa','building']]){
 const b=document.createElement('button');b.type='button';b.append(ico(i),t);b.setAttribute('aria-pressed',String(role===k));
 b.onclick=()=>{location.search='?as='+k};bar.append(b);
}
const reset=document.createElement('button');reset.type='button';reset.append(ico('reset'),'Reiniciar');reset.title='Volver a los datos de ejemplo';
reset.onclick=()=>{if(confirm('¿Volver a los datos de ejemplo? Se borra lo que cambiaste en la demo.')){resetPreview();location.reload()}};
bar.append(reset);
if(demo){const note=document.createElement('small');note.textContent='Los cambios quedan solo en tu navegador.';bar.append(note)}
document.body.append(bar);
const st=document.createElement('style');
st.textContent='.preview-bar{position:fixed;left:12px;bottom:12px;z-index:50;display:flex;flex-wrap:wrap;gap:6px;align-items:center;max-width:calc(100vw - 24px);background:#192f30;color:#fff;padding:8px 10px;border-radius:12px;box-shadow:0 8px 24px #0004;font-size:.85rem}.pb-ico{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.preview-bar button,.preview-bar a{display:inline-flex;align-items:center;gap:6px}.preview-bar button{padding:5px 10px;min-height:36px;font-size:.82rem;border-radius:8px}.preview-bar a{color:#d8f79d;font-weight:650;padding:6px 4px}.preview-bar small{margin:0;color:#c9d8d0;flex-basis:100%}.preview-bar [aria-pressed=true]{background:#d8f79d;border-color:#d8f79d;color:#173f32;font-weight:700}@media(max-width:560px){.preview-bar small{display:none}}';
document.head.append(st);

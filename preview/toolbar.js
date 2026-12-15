// Barra flotante de la vista previa y de la demo pública: cambiar de rol, reiniciar los datos y volver a la presentación.
import {resetPreview} from './mock-supabase.js';
const role=new URLSearchParams(location.search).get('as')||'docente';
const demo=location.pathname.startsWith('/demo');
const bar=document.createElement('div');bar.className='preview-bar';bar.setAttribute('role','region');bar.setAttribute('aria-label','Controles de la demo');
const title=document.createElement('strong');title.textContent=demo?'Demo':'Vista previa';bar.append(title);
if(demo){const back=document.createElement('a');back.href='/';back.textContent='← Presentación';bar.append(back)}
for(const [k,t] of [['docente','👩‍🏫 Docente'],['alumno','🎓 Alumno']]){
 const b=document.createElement('button');b.type='button';b.textContent=t;b.setAttribute('aria-pressed',String(role===k));
 b.onclick=()=>{location.search='?as='+k};bar.append(b);
}
const reset=document.createElement('button');reset.type='button';reset.textContent='↺ Reiniciar';reset.title='Volver a los datos de ejemplo';
reset.onclick=()=>{if(confirm('¿Volver a los datos de ejemplo? Se borra lo que cambiaste en la demo.')){resetPreview();location.reload()}};
bar.append(reset);
if(demo){const note=document.createElement('small');note.textContent='Los cambios quedan solo en tu navegador.';bar.append(note)}
document.body.append(bar);
const st=document.createElement('style');
st.textContent='.preview-bar{position:fixed;left:12px;bottom:12px;z-index:50;display:flex;flex-wrap:wrap;gap:6px;align-items:center;max-width:calc(100vw - 24px);background:#192f30;color:#fff;padding:8px 10px;border-radius:12px;box-shadow:0 8px 24px #0004;font-size:.85rem}.preview-bar button{padding:5px 10px;min-height:36px;font-size:.82rem;border-radius:8px}.preview-bar a{color:#d8f79d;font-weight:650;padding:6px 4px}.preview-bar small{margin:0;color:#c9d8d0;flex-basis:100%}.preview-bar [aria-pressed=true]{background:#d8f79d;border-color:#d8f79d;color:#173f32;font-weight:700}@media(max-width:560px){.preview-bar small{display:none}}';
document.head.append(st);

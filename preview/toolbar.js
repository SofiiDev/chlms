// Barra flotante de la vista previa: cambiar de usuario y reiniciar los datos de ejemplo.
import {resetPreview} from './mock-supabase.js';
const role=new URLSearchParams(location.search).get('as')||'docente';
const bar=document.createElement('div');bar.className='preview-bar';
bar.innerHTML='<strong>Vista previa</strong>';
for(const [k,t] of [['docente','👩‍🏫 Docente'],['alumno','🎓 Alumno']]){
 const b=document.createElement('button');b.type='button';b.textContent=t;b.setAttribute('aria-pressed',String(role===k));
 b.onclick=()=>{location.search='?as='+k};bar.append(b);
}
const reset=document.createElement('button');reset.type='button';reset.textContent='↺ Reiniciar datos';
reset.onclick=()=>{if(confirm('¿Volver a los datos de ejemplo?')){resetPreview();location.reload()}};
bar.append(reset);document.body.append(bar);
const st=document.createElement('style');
st.textContent='.preview-bar{position:fixed;left:12px;bottom:12px;z-index:50;display:flex;gap:6px;align-items:center;background:#192f30;color:#fff;padding:8px 10px;border-radius:12px;box-shadow:0 8px 24px #0004;font-size:.85rem}.preview-bar button{padding:5px 10px;font-size:.82rem;border-radius:8px}.preview-bar [aria-pressed=true]{background:#d8f79d;border-color:#d8f79d;font-weight:700}';
document.head.append(st);

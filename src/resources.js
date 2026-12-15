/** «1:02:03», «62:03», «3723» o «1h2m3s» → segundos. Vacío → null. */
export function parseTime(raw){
 const s=String(raw??'').trim().toLowerCase();
 if(!s)return null;
 let n=null;
 if(/^\d+(:\d{1,2}){0,2}$/.test(s))n=s.split(':').reduce((a,b)=>a*60+Number(b),0);
 else{const m=s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);if(m&&(m[1]||m[2]||m[3]))n=(+m[1]||0)*3600+(+m[2]||0)*60+(+m[3]||0)}
 if(n===null||!Number.isFinite(n))throw Error('No entiendo el tiempo «'+raw+'»: escribilo como 44:00 o 1:06:00.');
 return n;
}
export const formatTime=s=>{s=Math.max(0,Math.floor(s||0));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=String(s%60).padStart(2,'0');return h?h+':'+String(m).padStart(2,'0')+':'+x:m+':'+x};

/** Tramo de un video de YouTube: {start,end} en segundos (cualquiera puede faltar). */
export function clipMeta(start,end){
 const a=parseTime(start),b=parseTime(end),meta={};
 if(a)meta.start=a;
 if(b!==null){if(b<=(a||0))throw Error('El final del tramo tiene que ser después del inicio.');meta.end=b}
 return meta;
}

export function parseResource(raw) {
 let url;
 try { url=new URL(raw.trim()); } catch { throw Error('Pegá un enlace HTTPS de YouTube o Google Drive.'); }
 if(url.protocol!=='https:' || url.username || url.password || url.port) throw Error('Usá un enlace HTTPS del servicio original.');
 const host=url.hostname.toLowerCase(), path=url.pathname;
 if(['youtu.be','youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(host)) {
   const id=host==='youtu.be'?path.slice(1).split('/')[0]:path==='/watch'?url.searchParams.get('v'):path.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1];
   if(!/^[\w-]{11}$/.test(id||'')) throw Error('Elegí el enlace a un video específico de YouTube.');
   let meta={};
   try{meta=clipMeta(url.searchParams.get('start')||url.searchParams.get('t'),url.searchParams.get('end'))}catch{}
   return {resource_provider:'youtube',resource_id:id,resource_meta:meta};
 }
 if(host==='drive.google.com'||host==='docs.google.com') {
   const folder=path.match(/\/folders\/([\w-]+)/);
   const doc=host==='docs.google.com'&&path.match(/^\/(document|presentation|spreadsheets)(?:\/u\/\d+)?\/d\/([\w-]+)/);
   const id=folder?.[1]||doc?.[2]||path.match(/\/file\/d\/([\w-]+)/)?.[1]||url.searchParams.get('id');
   if(!/^[\w-]{8,200}$/.test(id||'')) throw Error('Elegí el enlace compartido de un archivo o carpeta de Drive.');
   return {resource_provider:'drive',resource_id:id,resource_meta:{type:folder?'folder':doc?doc[1]:'file',key:url.searchParams.get('resourcekey')||''}};
 }
 throw Error('Se admiten enlaces de YouTube y Google Drive.');
}

export function resourceLinks(a) {
 const id=encodeURIComponent(a.resource_id),meta=a.resource_meta||{};
 if(a.resource_provider==='youtube')return {embed:'https://www.youtube-nocookie.com/embed/'+id,open:'https://www.youtube.com/watch?v='+id+(meta.start?'&t='+Math.floor(meta.start):''),label:'Abrir en YouTube'};
 const suffix=meta.key?'?resourcekey='+encodeURIComponent(meta.key):'';
 if(meta.type==='folder')return {open:'https://drive.google.com/drive/folders/'+id+suffix,label:'Abrir carpeta en Drive'};
 const doc=['document','spreadsheets','presentation'].includes(meta.type);
 const base=doc?'https://docs.google.com/'+meta.type+'/d/'+id:'https://drive.google.com/file/d/'+id;
 return {embed:base+'/preview'+suffix,open:base+(doc?'/edit':'/view')+suffix,label:'Abrir en Google Drive'};
}
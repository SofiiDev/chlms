export function parseResource(raw) {
 let url;
 try { url=new URL(raw.trim()); } catch { throw Error('Pegá un enlace HTTPS de YouTube o Google Drive.'); }
 if(url.protocol!=='https:' || url.username || url.password || url.port) throw Error('Usá un enlace HTTPS del servicio original.');
 const host=url.hostname.toLowerCase(), path=url.pathname;
 if(['youtu.be','youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(host)) {
   const id=host==='youtu.be'?path.slice(1).split('/')[0]:path==='/watch'?url.searchParams.get('v'):path.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1];
   if(!/^[\w-]{11}$/.test(id||'')) throw Error('Elegí el enlace a un video específico de YouTube.');
   return {resource_provider:'youtube',resource_id:id,resource_meta:{}};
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
 if(a.resource_provider==='youtube')return {embed:'https://www.youtube-nocookie.com/embed/'+id,open:'https://www.youtube.com/watch?v='+id,label:'Abrir en YouTube'};
 const suffix=meta.key?'?resourcekey='+encodeURIComponent(meta.key):'';
 if(meta.type==='folder')return {open:'https://drive.google.com/drive/folders/'+id+suffix,label:'Abrir carpeta en Drive'};
 const doc=['document','spreadsheets','presentation'].includes(meta.type);
 const base=doc?'https://docs.google.com/'+meta.type+'/d/'+id:'https://drive.google.com/file/d/'+id;
 return {embed:base+'/preview'+suffix,open:base+(doc?'/edit':'/view')+suffix,label:'Abrir en Google Drive'};
}
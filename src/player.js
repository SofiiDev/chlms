// Reproductores protegidos: no se puede adelantar, cambiar la velocidad ni descargar desde el campus.
// Guardan hasta dónde se vio (por usuario y video) y avisan cuando el video se vio completo.
import {el,label as setLabel} from './ui.js';

let apiReady=null;
function youtubeApi(){
 if(window.YT?.Player)return Promise.resolve(window.YT);
 apiReady??=new Promise(resolve=>{
   const prev=window.onYouTubeIframeAPIReady;
   window.onYouTubeIframeAPIReady=()=>{prev?.();resolve(window.YT)};
   const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';document.head.append(s);
 });
 return apiReady;
}
const fmt=s=>{s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const memory=key=>({get:()=>JSON.parse(localStorage.getItem(key)||'{"max":0,"done":false}'),set:v=>localStorage.setItem(key,JSON.stringify(v))});

/** Controles propios: play/pausa, barra de avance (solo hacia atrás), volumen y pantalla completa. */
function shell(title){
 const wrap=el('div',null,'safe-player'),stage=el('div',null,'safe-stage'),shield=el('button',null,'safe-shield');
 shield.type='button';shield.setAttribute('aria-label','Reproducir o pausar '+title);
 const bar=el('div',null,'safe-controls'),play=el('button','▶','safe-play'),track=el('div',null,'safe-track');
 const seen=el('span',null,'safe-seen'),now=el('span',null,'safe-now'),time=el('span','0:00 / 0:00','safe-time');
 const mute=el('button','🔊'),full=el('button','⛶');
 for(const b of [play,mute,full])b.type='button';
 play.setAttribute('aria-label','Reproducir');mute.setAttribute('aria-label','Silenciar');full.setAttribute('aria-label','Pantalla completa');
 track.append(seen,now);track.setAttribute('role','slider');track.setAttribute('aria-label','Avance del video. Solo podés volver a partes ya vistas.');
 const note=el('p',null,'safe-note');note.setAttribute('role','status');
 bar.append(play,track,time,mute,full);
 wrap.append(stage,shield,bar,note);
 wrap.oncontextmenu=e=>e.preventDefault();
 full.onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else wrap.requestFullscreen?.()};
 return {wrap,stage,shield,play,track,seen,now,time,mute,note};
}

/**
 * @param id       id del video de YouTube
 * @param key      clave para recordar el avance (usuario + actividad + video)
 * @param locked   true: no se puede adelantar más allá de lo visto
 * @param onDone   se llama una vez cuando el video se vio completo
 * @param start,end tramo opcional en segundos: se ve y se mide solo esa parte
 */
export function youtubePlayer(id,{key,title='Video',locked=true,onDone,start=0,end=null}={}){
 const ui=shell(title),mem=memory('watch:'+key);let state=mem.get(),player,duration=0,warned=0;
 const s0=Math.max(0,Math.floor(start||0)),s1=end>s0?Math.floor(end):null;
 const span=()=>{const full=player?.getDuration?.()||0;return full?Math.max(0,Math.min(s1||full,full)-s0):0};
 const host=el('div');ui.stage.append(host);
 ui.wrap.classList.add('loading');
 function paint(t){
   const pct=duration?100*t/duration:0,max=duration?100*state.max/duration:0;
   ui.now.style.width=pct+'%';ui.seen.style.width=max+'%';ui.time.textContent=fmt(t)+' / '+fmt(duration);
 }
 function finish(){if(!state.done){state.done=true;mem.set(state);ui.wrap.classList.add('watched');onDone?.()}}
 youtubeApi().then(YT=>{
   player=new YT.Player(host,{videoId:id,host:'https://www.youtube-nocookie.com',
     playerVars:{controls:0,disablekb:1,modestbranding:1,rel:0,fs:0,iv_load_policy:3,playsinline:1,start:s0+Math.floor(state.max),...(s1?{end:s1}:{})},
     events:{
       onReady:()=>{ui.wrap.classList.remove('loading');duration=span();paint(state.max)},
       onStateChange:e=>{
         const playing=e.data===YT.PlayerState.PLAYING;setLabel(ui.play,playing?'❚❚':'▶');ui.play.setAttribute('aria-label',playing?'Pausar':'Reproducir');
         if(e.data===YT.PlayerState.ENDED)finish();
       },
       onPlaybackRateChange:()=>player.setPlaybackRate(1)
     }});
   let mounted=false;
   const timer=setInterval(()=>{
     if(!ui.wrap.isConnected){if(mounted){clearInterval(timer);player?.destroy?.()}return}
     mounted=true;
     if(!player?.getCurrentTime)return;
     duration||=span();
     const abs=player.getCurrentTime(),t=abs-s0;
     if(t<-1){player.seekTo(s0+state.max,true);return}
     if(s1&&abs>=s1-0.5){if(player.getPlayerState?.()===1)player.pauseVideo();if(state.max<duration){state.max=duration;mem.set(state)}finish();paint(duration);return}
     if(locked&&!state.done&&t>state.max+2){
       player.seekTo(s0+state.max,true);
       if(Date.now()-warned>3000){warned=Date.now();ui.note.textContent='Este video no se puede adelantar: miralo completo para continuar.'}
       return;
     }
     if(t>state.max){state.max=Math.min(t,duration||t);mem.set(state)}
     if(duration&&state.max>=duration-1.5)finish();
     paint(Math.max(0,t));
   },500);
 });
 const toggle=()=>{
   if(!player?.getPlayerState)return;
   if(player.getPlayerState()===1)return player.pauseVideo();
   if(s1&&player.getCurrentTime()>=s1-0.5)player.seekTo(s0,true);
   player.playVideo();
 };
 ui.shield.onclick=toggle;ui.play.onclick=toggle;
 ui.mute.onclick=()=>{if(!player)return;if(player.isMuted()){player.unMute();setLabel(ui.mute,'🔊')}else{player.mute();setLabel(ui.mute,'🔇')}};
 ui.track.onclick=e=>{
   if(!player||!duration)return;
   const r=ui.track.getBoundingClientRect(),target=duration*(e.clientX-r.left)/r.width;
   if(locked&&!state.done&&target>state.max){ui.note.textContent='Solo podés volver a partes que ya viste.';return}
   player.seekTo(s0+target,true);
 };
 ui.wrap.addEventListener('keydown',e=>{if(e.key===' '||e.key==='k'){e.preventDefault();toggle()}});
 if(state.done)ui.wrap.classList.add('watched');
 return ui.wrap;
}

/** Video subido al campus: controles propios, sin menú de descarga ni cambio de velocidad. */
export function filePlayer(url,{key,title='Video',locked=true,onDone}={}){
 const ui=shell(title),mem=memory('watch:'+key);let state=mem.get();
 const video=el('video');video.src=url;video.preload='metadata';video.playsInline=true;
 video.controlsList='nodownload noplaybackrate noremoteplayback';video.disablePictureInPicture=true;video.disableRemotePlayback=true;
 ui.stage.append(video);
 const paint=()=>{const d=video.duration||0;ui.now.style.width=(d?100*video.currentTime/d:0)+'%';ui.seen.style.width=(d?100*state.max/d:0)+'%';ui.time.textContent=fmt(video.currentTime)+' / '+fmt(d)};
 video.onloadedmetadata=()=>{video.currentTime=Math.min(state.max,video.duration||0);paint()};
 video.ontimeupdate=()=>{
   if(locked&&!state.done&&video.currentTime>state.max+1.5){video.currentTime=state.max;ui.note.textContent='Este video no se puede adelantar.';return}
   if(video.currentTime>state.max){state.max=video.currentTime;mem.set(state)}
   paint();
 };
 video.onratechange=()=>{if(video.playbackRate!==1)video.playbackRate=1};
 video.onended=()=>{if(!state.done){state.done=true;mem.set(state);ui.wrap.classList.add('watched');onDone?.()}};
 video.onplay=()=>{setLabel(ui.play,'❚❚')};video.onpause=()=>{setLabel(ui.play,'▶')};
 const toggle=()=>video.paused?video.play():video.pause();
 ui.shield.onclick=toggle;ui.play.onclick=toggle;
 ui.mute.onclick=()=>{video.muted=!video.muted;setLabel(ui.mute,video.muted?'🔇':'🔊')};
 ui.track.onclick=e=>{const r=ui.track.getBoundingClientRect(),t=(video.duration||0)*(e.clientX-r.left)/r.width;if(locked&&!state.done&&t>state.max){ui.note.textContent='Solo podés volver a partes que ya viste.';return}video.currentTime=t};
 if(state.done)ui.wrap.classList.add('watched');
 return ui.wrap;
}

export const watched=key=>memory('watch:'+key).get().done;

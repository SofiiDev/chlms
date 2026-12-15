// Íconos temáticos propios del campus (trazo uniforme, 24 × 24) y sus colores.
// Se dibujan con createElementNS, sin innerHTML.
const P=(d)=>['path',d],C=(cx,cy,r)=>['circle',cx,cy,r],R=(x,y,w,h,rx)=>['rect',x,y,w,h,rx];

export const ICONS={
 vocab:{label:'Vocabulario',shapes:[P('M5 19V5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2 2 2 0 0 0 2 2h12'),P('M9.5 13l2.5-6 2.5 6M10.4 11h3.2')]},
 tools:{label:'Herramientas',shapes:[P('M14.7 6.3a4 4 0 0 0-5.4 5.2L4 16.8 7.2 20l5.3-5.3a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.4-.4-.4-2.4z')]},
 files:{label:'Archivos',shapes:[P('M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'),P('M3 10h18')]},
 video:{label:'Videos',shapes:[R(3,5,18,14,2.5),P('M10 9.2v5.6l4.6-2.8z')]},
 task:{label:'Tareas',shapes:[R(5,4.5,14,16.5,2),R(9,2.5,6,4,1),P('M9 13.5l2 2 4-4.5')]},
 reading:{label:'Lectura',shapes:[P('M3 6.5c3-1.5 6-1.5 9 0V20c-3-1.5-6-1.5-9 0z'),P('M21 6.5c-3-1.5-6-1.5-9 0V20c3-1.5 6-1.5 9 0z')]},
 idea:{label:'Idea clave',shapes:[P('M9.5 18h5M10.5 21h3'),P('M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.1v.1h5v-.1c0-.8.4-1.6 1.1-2.1A6 6 0 0 0 12 3z')]},
 important:{label:'Importante',shapes:[P('M12 3.5l9 16H3z'),P('M12 10v4.5M12 17.2h.01')]},
 example:{label:'Ejemplo',shapes:[C(10.5,10.5,6),P('M15 15l5.5 5.5')]},
 activity:{label:'Actividad',shapes:[P('M4 20l4.5-1L19.5 8 16 4.5 5 15.5z'),P('M13.5 7l3.5 3.5')]},
 reflect:{label:'Para reflexionar',shapes:[P('M4 5h16v11H9.5L5 19.5V16H4z'),P('M8 9h8M8 12.3h5')]},
 goals:{label:'Objetivos',shapes:[C(12,12,9),C(12,12,5),C(12,12,1.2)]},
 summary:{label:'Resumen',shapes:[P('M9.5 6.5h10.5M9.5 12h10.5M9.5 17.5h10.5'),P('M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01')]},
 links:{label:'Enlaces',shapes:[P('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1'),P('M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1')]},
 audio:{label:'Audio',shapes:[P('M4 15v-3a8 8 0 0 1 16 0v3'),R(3,14,4.5,6,1.5),R(16.5,14,4.5,6,1.5)]},
 quiz:{label:'Autoevaluación',shapes:[P('M3.5 6.5l1.5 1.5 2.5-3M3.5 12.5l1.5 1.5 2.5-3M3.5 18.5l1.5 1.5 2.5-3'),P('M11 6.5h9.5M11 12.5h9.5M11 18.5h9.5')]},
 group:{label:'Trabajo en grupo',shapes:[C(9,8,3.2),P('M3 20a6 6 0 0 1 12 0'),C(17,9.5,2.5),P('M16 14.6a5 5 0 0 1 5 4.9')]},
 time:{label:'Tiempo estimado',shapes:[C(12,12,9),P('M12 7v5l3.2 2')]},
 fact:{label:'Dato curioso',shapes:[P('M12 3l2 6.2 6.2 2-6.2 2L12 19.5l-2-6.3-6.2-2 6.2-2z'),P('M19 3.5v3M17.5 5h3')]}
};
// Íconos de interfaz (no aparecen en el selector de secciones temáticas).
const UI={
 // Íconos de interfaz (reemplazan a los emojis en botones, avisos y menús).
 teacher:{shapes:[P('M2 3h20M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3M7 21l5-5 5 5')]},
 flask:{shapes:[P('M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3'),P('M7 15h10')]},
 eye:{shapes:[P('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z'),C(12,12,3)]},
 lock:{shapes:[R(4,11,16,10,2),P('M8 11V7a4 4 0 0 1 8 0v4')]},
 unlock:{shapes:[R(4,11,16,10,2),P('M8 11V7a4 4 0 0 1 7.8-1.3')]},
 clip:{shapes:[P('m21.4 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57a4 4 0 1 1 5.66 5.66l-8.58 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48')]},
 doc:{shapes:[P('M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'),P('M14 2v6h6M9 13h6M9 17h6')]},
 slides:{shapes:[R(2,3,20,14,2),P('M8 21h8M12 17v4')]},
 x:{shapes:[P('M18 6 6 18M6 6l12 12')]},
 check:{shapes:[P('M20 6 9 17l-5-5')]},
 checkcircle:{shapes:[C(12,12,9.5),P('m8 12 3 3 5-6')]},
 hourglass:{shapes:[P('M6 2h12M6 22h12M7 2v4l5 6-5 6v4M17 2v4l-5 6 5 6v4')]},
 alert:{shapes:[P('M12 3.5l9 16H3z'),P('M12 10v4.5M12 17.2h.01')]},
 calendar:{shapes:[R(3,4,18,18,2),P('M16 2v4M8 2v4M3 10h18')]},
 pencil:{shapes:[P('M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z')]},
 todo:{shapes:[R(4,4,16,16,3)]},
 clock:{shapes:[C(12,12,9.5),P('M12 7v5l3 2')]},
 timer:{shapes:[C(12,13,8),P('M12 9v4l2 2M9 2h6')]},
 shuffle:{shapes:[P('M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5')]},
 grad:{shapes:[P('M22 10 12 5 2 10l10 5 10-5z'),P('M6 12v5c3 3 9 3 12 0v-5')]},
 list:{shapes:[P('M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01')]},
 quote:{shapes:[P('M3 21c3 0 7-1 7-8V5H3v8h4M14 21c3 0 7-1 7-8V5h-7v8h4')]},
 image:{shapes:[R(3,3,18,18,2),C(9,9,2),P('m21 15-5-5L5 21')]},
 link:{shapes:[P('M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7'),P('M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7')]},
 sparkles:{shapes:[P('M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z'),P('M19 3v4M17 5h4')]},
 trash:{shapes:[P('M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6')]},
 star:{shapes:[P('M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z')]},
 expand:{shapes:[P('M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7')]},
 download:{shapes:[P('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3')]},
 pin:{shapes:[P('M12 17v5M9 10.8V4h6v6.8l3 3.2H6z')]},
 inbox:{shapes:[P('M22 12h-6l-2 3h-4l-2-3H2'),P('M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z')]},
 exam:{shapes:[R(8,2,8,4,1),P('M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'),P('m9 14 2 2 4-4')]},
 bell:{shapes:[P('M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9'),P('M10.3 21a1.94 1.94 0 0 0 3.4 0')]},
 mail:{shapes:[R(2,4,20,16,2),P('m22 7-10 6L2 7')]},
 volume:{shapes:[P('M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14')]},
 mute:{shapes:[P('M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6')]},
 play:{shapes:[P('M7 4v16l13-8z')]},
 pause:{shapes:[P('M8 5v14M16 5v14')]},
 zap:{shapes:[P('M13 2 3 14h9l-1 8 10-12h-9z')]},
 flag:{shapes:[P('M4 22V4s2-1 5-1 5 2 8 2 3-1 3-1v11s-1 1-3 1-5-2-8-2-5 1-5 1')]},
 spark:{shapes:[P('M12 3c.5 4.5 4.5 8.5 9 9-4.5.5-8.5 4.5-9 9-.5-4.5-4.5-8.5-9-9 4.5-.5 8.5-4.5 9-9z')]},
 sun:{shapes:[C(12,12,4),P('M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4')]},
 split:{shapes:[R(3,4,18,16,2),P('M12 4v16')]},
 lesson:{shapes:[R(3,3,18,18,2),P('M3 9h18M9 21V9')]},
 radio:{shapes:[C(12,12,9),C(12,12,4)]},
 diamond:{shapes:[P('M12 2l10 10-10 10L2 12z')]},
 cards:{shapes:[R(7,3,14,14,2),P('M3 7v12a2 2 0 0 0 2 2h12')]},
 checkbox:{shapes:[R(3,3,18,18,3),P('m8 12 3 3 5-6')]},
 truefalse:{shapes:[P('m2 12 3 3 5-6'),P('M15 9l6 6M21 9l-6 6')]},
 blank:{shapes:[P('M4 19h16M4 12h4M10 12h4')]},
 heading:{shapes:[P('M6 4v16M18 4v16M6 12h12')]},
 para:{shapes:[P('M13 4v16M17 4v16M19 4H9.5a4.5 4.5 0 0 0 0 9H13')]},
 section:{shapes:[R(3,5,18,14,2)]},
 columns:{shapes:[R(3,4,18,16,2),P('M9 4v16M15 4v16')]},
 chevron:{shapes:[P('m9 6 6 6-6 6')]},
 divider:{shapes:[P('M4 12h16')]},
 building:{shapes:[P('M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h3a1 1 0 0 1 1 1v11M2 21h20M8 7h4M8 11h4M8 15h4')]},
 users:{shapes:[C(9,8,3.5),P('M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5')]},
 search:{shapes:[C(11,11,7),P('M20 20l-4-4')]},
 plus:{shapes:[P('M12 5v14M5 12h14')]},

 sprout:{shapes:[P('M12 21v-6C5 15 3 12 3 7c6 0 9 3 9 8zm0-3C12 6 16 3 21 3c0 6-3 9-9 9M7 21h10')]},
 compass:{shapes:[C(12,12,9.5),P('M17 7l-3 7-7 3 3-7z')]},
 medal:{shapes:[C(12,15,6.5),P('M9 9L5 3h5l3 5M14 6l2-3h4l-4 7M10 15l1.5 1.5 3-3')]},
 trophy:{shapes:[P('M6 3h12v6a6 6 0 0 1-12 0zM6 5H2q0 7 5 7M18 5h4q0 7-5 7M12 15v5M7 21h10')]},
 crown:{shapes:[P('M5 17L2 6l6 5 4-8 4 8 6-5-3 11zM6 21h12')]},
 course:{shapes:[R(3,4,18,16,2.5),P('M7 9h10M7 13h6'),P('M14.5 17.5l1.2-3.3 3.3-3.3 2.1 2.1-3.3 3.3z')]},
 rules:{shapes:[P('M4 7h9M17 7h3M4 17h3M11 17h9'),C(15,7,2),C(9,17,2)]}
};
export const COLORS={teal:['Verde','#1f6f5c'],blue:['Azul','#2c67a6'],purple:['Violeta','#6a4bb0'],orange:['Naranja','#b0510e'],rose:['Rosa','#ac355d'],amber:['Mostaza','#865a00']};

const NS='http://www.w3.org/2000/svg';
/** Dibuja un ícono temático. */
export function icon(key,{size=24,label}={}){
 const def=ICONS[key]||UI[key];const svg=document.createElementNS(NS,'svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width',size);svg.setAttribute('height',size);
 svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');
 svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
 if(label){svg.setAttribute('role','img');svg.setAttribute('aria-label',label)}else svg.setAttribute('aria-hidden','true');
 for(const [tag,...a] of def?.shapes||[]){
   const n=document.createElementNS(NS,tag);
   if(tag==='path')n.setAttribute('d',a[0]);
   if(tag==='circle'){n.setAttribute('cx',a[0]);n.setAttribute('cy',a[1]);n.setAttribute('r',a[2])}
   if(tag==='rect'){n.setAttribute('x',a[0]);n.setAttribute('y',a[1]);n.setAttribute('width',a[2]);n.setAttribute('height',a[3]);n.setAttribute('rx',a[4])}
   svg.append(n);
 }
 return svg;
}
/** Insignia de color con el ícono (fondo suave, trazo del color elegido). */
export function badge(key,color='teal',size=24){
 const b=document.createElement('span');b.className='theme-badge';b.style.setProperty('--tc',(COLORS[color]||COLORS.teal)[1]);
 b.append(icon(key,{size}));return b;
}
export const colorOf=c=>(COLORS[c]||COLORS.teal)[1];

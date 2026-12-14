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

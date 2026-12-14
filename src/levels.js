export const levels=[
 {name:'Rookie',min:0,icon:'sprout',color:'teal'},
 {name:'Explorador',min:20,icon:'compass',color:'blue'},
 {name:'Aprendiz',min:50,icon:'reading',color:'purple'},
 {name:'Especialista',min:100,icon:'goals',color:'orange'},
 {name:'Experto',min:200,icon:'medal',color:'rose'},
 {name:'Maestro',min:350,icon:'trophy',color:'purple'},
 {name:'Leyenda',min:500,icon:'crown',color:'amber'}
];

export function learningProgress(courses){
 const completed=courses.reduce((sum,c)=>sum+new Set(c.status.units
   .filter(u=>u.status==='approved'&&u.total>0&&u.done===u.total)
   .map(u=>u.name)).size,0);
 const points=completed*10;
 const current=levels.filter(level=>level.min<=points).at(-1);
 const next=levels[levels.indexOf(current)+1];
 return {completed,points,current,next};
}
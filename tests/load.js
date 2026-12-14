import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';
const users=new SharedArray('sessions',()=>JSON.parse(open(__ENV.LOAD_USERS_FILE || '../load-users.json')));
if(users.length<100 || new Set(users.map(x=>x.access_token)).size<100)throw Error('Se requieren 100 sesiones de prueba distintas.');
export const options={scenarios:{campus:{executor:'constant-vus',vus:100,duration:'2m'}},thresholds:{http_req_failed:['rate<0.01'],http_req_duration:['p(95)<1500'],checks:['rate>0.99']}};
export default function(){
 const {access_token,course_id}=users[__VU-1];
 const opts={headers:{apikey:__ENV.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+access_token}};
 for(const [path,needsRows] of [['courses?select=id,title&limit=24',true],['activities?course_id=eq.'+course_id+'&select=id,title&limit=30',true],['posts?course_id=eq.'+course_id+'&select=id,body&limit=30',false]]){
 const res=http.get(__ENV.SUPABASE_URL+'/rest/v1/'+path,opts);
 check(res,{'lectura autorizada':r=>r.status===200&&Array.isArray(r.json())&&(!needsRows||r.json().length>0)});sleep(2)
 }
}

import {build} from 'esbuild';
import {mkdir,copyFile} from 'node:fs/promises';
const {SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:key}=process.env;
if (!url || !key) throw Error('Configurá SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY.');
if (key.startsWith('sb_secret_') || (key.split('.')[1] && JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role !== 'anon')) throw Error('Usá una clave pública de Supabase.');
await Promise.all(['dist/campus','dist/demo'].map(d=>mkdir(d,{recursive:true})));
// / = presentación comercial · /campus/ = campus real · /demo/ = campus con datos de ejemplo (sin Supabase)
await Promise.all([['landing.html','index.html'],['index.html','campus/index.html'],['style.css','style.css'],['demo.html','demo/index.html']].map(([from,to])=>copyFile('src/'+from,'dist/'+to)));
await build({entryPoints:['src/app.js'],bundle:true,minify:true,outfile:'dist/app.js',define:{CAMPUS_URL:JSON.stringify(url),CAMPUS_KEY:JSON.stringify(key)}});
await build({entryPoints:['preview/demo-entry.js'],bundle:true,minify:true,format:'esm',outfile:'dist/demo/app.js',alias:{'@supabase/supabase-js':'./preview/mock-supabase.js'},define:{CAMPUS_URL:'"preview"',CAMPUS_KEY:'"preview"'}});

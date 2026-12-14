import {build} from 'esbuild';
import {mkdir,copyFile} from 'node:fs/promises';
const {SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:key}=process.env;
if (!url || !key) throw Error('Configurá SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY.');
if (key.startsWith('sb_secret_') || (key.split('.')[1] && JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role !== 'anon')) throw Error('Usá una clave pública de Supabase.');
await mkdir('dist',{recursive:true});
await Promise.all(['index.html','style.css'].map(file=>copyFile('src/'+file,'dist/'+file)));
await build({entryPoints:['src/app.js'],bundle:true,minify:true,outfile:'dist/app.js',define:{CAMPUS_URL:JSON.stringify(url),CAMPUS_KEY:JSON.stringify(key)}});

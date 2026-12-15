import './build.mjs';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const types={html:'text/html',js:'text/javascript',css:'text/css'};
const routes={'/':'index.html','/campus':'campus/index.html','/campus/':'campus/index.html','/demo':'demo/index.html','/demo/':'demo/index.html'};
createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 const file=routes[path]||({'/app.js':1,'/style.css':1,'/demo/app.js':1}[path]&&path.slice(1));
 if (!file){res.writeHead(404).end();return;}
 res.setHeader('Content-Type',types[file.split('.').pop()]+'; charset=utf-8');
 res.end(await readFile('dist/'+file));
}).listen(4173,'127.0.0.1',()=>console.log('Cheap LMS en http://localhost:4173 · campus en /campus/ · demo en /demo/'));

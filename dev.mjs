import './build.mjs';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const assets={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']};
createServer(async(req,res)=>{
 const asset=assets[new URL(req.url,'http://localhost').pathname];
 if (!asset){res.writeHead(404).end();return;}
 res.setHeader('Content-Type',asset[1]+'; charset=utf-8');
 res.end(await readFile('dist/'+asset[0]));
}).listen(4173,'127.0.0.1',()=>console.log('Cheap LMS en http://localhost:4173'));

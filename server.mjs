import http from 'node:http';
import {readFileSync,writeFileSync,mkdirSync,renameSync,existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const dir=process.env.DATA_DIR||path.join(root,'storage');
mkdirSync(dir,{recursive:true});
const file=path.join(dir,'counts.json');
let state=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{revision:0,rows:[]};
const html=readFileSync(path.join(root,'index.html'));
const fields=['id','session','date','counter','location','sku','desc','system','actual','notes'];
function valid(row){
 return row&&fields.every(k=>typeof row[k]==='string'&&row[k].length<=2000)&&
 ['id','session','date','counter','location','sku'].every(k=>row[k].trim())&&
 ['system','actual'].every(k=>row[k].trim()!==''&&Number.isFinite(Number(row[k]))&&Number(row[k])>=0);
}
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
http.createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,'http://localhost');
 if(req.method==='GET'&&url.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});res.end(html);return}
 if(url.pathname==='/api/counts'&&req.method==='GET'){json(res,200,state);return}
 if(url.pathname==='/api/counts'&&req.method==='PUT'){
 let chunks=[],size=0;
 for await(const chunk of req){size+=chunk.length;if(size>10_000_000){json(res,413,{error:'Data terlalu besar'});return}chunks.push(chunk)}
 let next;try{next=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{json(res,400,{error:'Data tidak valid'});return}
 if(!Array.isArray(next.rows)||!next.rows.every(valid)||new Set(next.rows.map(r=>r.id)).size!==next.rows.length){json(res,400,{error:'Data tidak valid'});return}
 if(next.revision!==state.revision){json(res,409,{error:'Data berubah'});return}
 const updated={revision:state.revision+1,rows:next.rows.map(r=>Object.fromEntries(fields.map(k=>[k,r[k]])))};
 writeFileSync(file+'.tmp',JSON.stringify(updated));renameSync(file+'.tmp',file);state=updated;json(res,200,state);return;
 }
 json(res,404,{error:'Halaman tidak ditemukan'});
 }catch(e){console.error(e);if(!res.headersSent)json(res,500,{error:'Kesalahan server'});else res.end()}
}).listen(Number(process.env.PORT||10000),'0.0.0.0',()=>console.log('Cycle Count berjalan pada port '+(process.env.PORT||10000)));

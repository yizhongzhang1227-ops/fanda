"use strict";
const lib = new URL('./runtime/',self.location.href).href;
const dbname='fanda-app-'+new URL('.',location.href).pathname, file='/state/campus.sqlite3';
let py, db, localRev=null;
function signal(stage){self.postMessage({stage});}
const locked=fn=>navigator.locks?navigator.locks.request(dbname,fn):fn();
async function openStore() {
  return await new Promise((ok,no)=>{
    const req=indexedDB.open(dbname,1);
    req.onupgradeneeded=()=>req.result.createObjectStore("state");
    req.onsuccess=()=>ok(req.result);
    req.onerror=()=>no(req.error);
  });
}
function state(value){
  return new Promise((ok,no)=>{
    const tx=db.transaction("state",value?"readwrite":"readonly"), store=tx.objectStore("state");
    const operation=value?store.put(value,"current"):store.get("current");
    tx.oncomplete=()=>ok(operation.result);
    tx.onabort=()=>no(tx.error);
  })
}
async function load(){
  const current=await state();
  if(current&&current.rev!==localRev){
    py.FS.writeFile(file,current.bytes);
    py.globals.get('reset_pair')(current.pair);
    localRev=current.rev;
  }
  return current;
}
async function save(){
  const rev=crypto.randomUUID();
  await state({rev,bytes:py.FS.readFile(file),pair:py.globals.get('pairs')()});
  localRev=rev;
}
async function start(){
  signal('正在加载浏览器内的 Python 环境');
  const app=fetch('./modules.json').then(r=>{if(!r.ok)throw Error('modules '+r.status);return r.json()});
  importScripts(lib+'pyodide.js');
  py=await loadPyodide({indexURL:lib});
  signal('正在加载本地 SQLite 与饭搭模块');
  await py.loadPackage(['sqlite3','hashlib']);
  py.FS.mkdirTree('/fanda');py.FS.mkdirTree('/state');
  const code=await app;
  for(const [name,text] of Object.entries(code))if(name!=='bridge.py')py.FS.writeFile('/fanda/'+name,text);
  py.runPython(code['bridge.py']);
  signal('正在恢复当前浏览器的订单');
  db=await openStore();
  await locked(async()=>{const current=await load();py.runPython(current?'resume()':'C.setup()');await save()});
  signal('ready');
}
let jobs=start().catch(e=>{console.error(e);self.postMessage({stage:'failed',reason:String(e).slice(-400)})});
onmessage=ev=>{
 const {id,payload}=ev.data;
 jobs=jobs.then(()=>locked(async()=>{
  const before=await load(),counter=py.FS.stat(file).mtime.getTime(),msg=py.globals.get('request')(payload);
  if(before?.pair!==py.globals.get('pairs')()||counter!==py.FS.stat(file).mtime.getTime()||JSON.parse(payload)[0]!=='/api/state')await save();
  self.postMessage({id,msg});
 })).catch(e=>{console.error(e);localRev=null;self.postMessage({id,msg:JSON.stringify({ok:false,error:'浏览器无法保存订单，请检查可用空间与站点存储权限。'})})})
}

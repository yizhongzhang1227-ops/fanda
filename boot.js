"use strict";
const FandaLocal=(()=>{
  const worker=new Worker("./worker.js"),pending=new Map();let id=0,live=false;
  const report=document.getElementById("runtimeStep");
  function failed(){
    report.textContent="加载未完成，请使用新版浏览器打开并允许本站本地存储。";
    document.getElementById("runtimeRetry").hidden=false;
  }
  worker.onerror=failed;
  worker.onmessage=ev=>{
    const r=ev.data;
    if(r.stage==="failed"){console.error(r.reason);return failed()}
    if(r.stage==="ready"&&!live){
      live=true;
      const s=document.createElement("script");s.src='./app.js';s.onerror=failed;document.body.appendChild(s);
      return;
    }
    if(r.stage){report.textContent=r.stage;return;}
    const cb=pending.get(r.id);if(!cb)return;
    pending.delete(r.id);cb(JSON.parse(r.msg));
  };
  setTimeout(()=>{if(!live)document.getElementById("runtimeRetry").hidden=false},45000);
  return async (route,d,h={})=>{
    const result=await new Promise(resolve=>{
      const key=++id;pending.set(key,resolve);
      worker.postMessage({id:key,payload:JSON.stringify([route,d,h["X-Role"]||"",h["X-Mobile"]??null])})
    })
    if(!result.ok)throw Error(result.error);
    const v=result.value;
    if(route==='/api/pair'||route==='/api/mobile/pair'){
      const link=new URL("./",location.href);link.searchParams.set('role',route==='/api/pair'?'peer':'mobile');link.hash=v.local.split('#')[1];
      v.url=v.local=link.href;
    }
    return v;
  };
})();

import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { createExtractionApiClient } from '../apps/web/src/dashboard/extractionApiClient.ts';

const ROOT = process.env['PSC_BACKEND_ROOT']; if (ROOT === undefined || ROOT.length === 0) throw new Error('PSC_BACKEND_ROOT is required');
const ORIGIN = 'http://127.0.0.1:5173';
const freePort = () => new Promise<number>((resolve, reject) => { const s = createServer(); s.once('error', reject); s.listen(0,'127.0.0.1',()=>{const a=s.address(); if(!a||typeof a==='string'){s.close();reject(new Error('no port'));return;} const p=a.port; s.close(()=>resolve(p));});});
const root = mkdtempSync(join(tmpdir(),'psc-ui-backend-probe-'));
const runtime = join(root,'runtime');
const port = await freePort();
const child = spawn(process.execPath,['--import','tsx','apps/server/src/main.ts'],{cwd:ROOT,env:{...process.env,PORT:String(port),PSC_RUNTIME_DIR:runtime,PSC_E2E_NO_KEY:'1',PSC_EXTRACTION_ENABLED:'1'},stdio:['ignore','pipe','pipe'],windowsHide:true});
let serverLog=''; child.stderr.on('data',d=>{serverLog+=String(d);});
const base=`http://127.0.0.1:${port}`;
const cookieMap=new Map<string,string>();
const cookies=()=>cookieMap.size?[...cookieMap.entries()].map(([k,v])=>`${k}=${v}`).join('; '):undefined;
const browserFetch: typeof fetch = async (input, init) => {
  const headers=new Headers(init?.headers); const c=cookies(); if(c) headers.set('cookie',c); headers.set('origin',ORIGIN);
  const response=await fetch(new URL(String(input),`${base}/`).toString(),{...init,headers});
  const values=(response.headers as Headers & {getSetCookie?:()=>string[]}).getSetCookie?.()??[];
  for(const value of values){const pair=value.split(';',1)[0]??'';const i=pair.indexOf('=');if(i>0)cookieMap.set(pair.slice(0,i),pair.slice(i+1));}
  return response;
};
try {
  let up=false; for(let i=0;i<200;i++){try{const r=await fetch(`${base}/api/health`);if(r.ok){up=true;break;}}catch{} await new Promise(r=>setTimeout(r,100));}
  if(!up) throw new Error('server did not start: '+serverLog);
  const csrf=async()=>{const r=await browserFetch('/api/auth/csrf',{headers:{Accept:'application/json'}});const b=await r.json() as any;if(typeof b.csrfToken!=='string')throw new Error('csrf failed '+r.status);return b.csrfToken;};
  const email=`synthetic-ui-backend-${Date.now()}@example.test`; const password='Synthetic-Passw0rd-2026!';
  let token=await csrf();
  let r=await browserFetch('/api/auth/register',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json','x-csrf-token':token},body:JSON.stringify({email,password})});
  if(r.status!==201) throw new Error('register '+r.status+' '+JSON.stringify(await r.json()));
  token=await csrf();
  r=await browserFetch('/api/auth/login',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json','x-csrf-token':token},body:JSON.stringify({email,password})});
  if(r.status!==200) throw new Error('login '+r.status+' '+JSON.stringify(await r.json()));
  r=await browserFetch('/api/auth/me',{headers:{Accept:'application/json'}});
  const me=await r.json() as any; const sessionRef=r.headers.get('X-PSC-Session-Ref');
  if(r.status!==200||typeof me.user?.id!=='string'||!sessionRef) throw new Error('me failed '+r.status);
  const identity={id:me.user.id,sessionRef};
  token=await csrf();
  r=await browserFetch('/api/cases',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json','x-csrf-token':token},body:JSON.stringify({label:'Synthetic backend probe case',jurisdiction:'Georgia'})});
  if(r.status!==201) throw new Error('case '+r.status+' '+JSON.stringify(await r.json()));
  const caseId=(await r.json() as any).case.id as string;
  const pdf=await PDFDocument.create(); pdf.setTitle('Synthetic probe document'); pdf.addPage(); const bytes=await pdf.save();
  token=await csrf(); const form=new FormData(); form.append('file',new File([bytes],'synthetic.pdf',{type:'application/pdf'}));
  r=await browserFetch(`/api/cases/${caseId}/documents`,{method:'POST',headers:{Accept:'application/json','x-csrf-token':token},body:form});
  if(r.status!==201) throw new Error('upload '+r.status+' '+JSON.stringify(await r.json()));
  const documentId=(await r.json() as any).document.id as string;
  const api=createExtractionApiClient({fetch:browserFetch,csrf,session:()=>identity,documentLabel:'Synthetic probe document'});
  const created=await api.createManualAssertion(caseId,documentId,{fieldId:'document-type',page:1,value:'Synthetic backend integration value'});
  if(!created.ok) throw new Error('manual create '+JSON.stringify(created.failure));
  const confirmed=await api.updateManualAssertion(caseId,documentId,created.value.id,{action:'confirm',expectedDataVersion:1});
  if(!confirmed.ok||confirmed.value.kind!=='stored'||confirmed.value.assertion.confirmationState!=='confirmed') throw new Error('confirm failed '+JSON.stringify(confirmed));
  const listed=await api.listManualAssertions(caseId,documentId);
  if(!listed.ok||listed.value.length!==1||listed.value[0].value!=='Synthetic backend integration value') throw new Error('list failed '+JSON.stringify(listed));
  const latest=await api.latest(caseId,documentId);
  if(!latest.ok||latest.value.kind!=='none') throw new Error('latest failed '+JSON.stringify(latest));
  const revoked=await api.updateManualAssertion(caseId,documentId,created.value.id,{action:'revoke',expectedDataVersion:2});
  if(!revoked.ok) throw new Error('revoke failed '+JSON.stringify(revoked));
  const after=await api.listManualAssertions(caseId,documentId);
  if(!after.ok||after.value.length!==0) throw new Error('after revoke '+JSON.stringify(after));
  console.log(JSON.stringify({ok:true,port,caseId,documentId,created:created.value.confirmationState,confirmed:confirmed.value.assertion.confirmationState,listedCount:listed.value.length,latest:latest.value.kind,revoked:revoked.value.kind,afterCount:after.value.length,serverLog}));
} catch (error) {
  console.error(JSON.stringify({ok:false,error:String(error),serverLog})); process.exitCode=1;
} finally {
  child.kill(); await new Promise(r=>setTimeout(r,500)); try{rmSync(root,{recursive:true,force:true});}catch{}
}



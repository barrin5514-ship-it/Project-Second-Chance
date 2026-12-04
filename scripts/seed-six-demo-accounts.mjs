#!/usr/bin/env node
/**
 * Seed six separate synthetic demo accounts without bypassing registration
 * rate limits. Run only after the normal local registration window has reset.
 * Each account receives one clearly fictional case and three synthetic PDFs.
 */
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const base = (process.env.PSC_DEMO_API_URL ?? 'http://127.0.0.1:3001').replace(/\/$/, '');
const password = process.env.PSC_DEMO_PASSWORD;
const origin = process.env.PSC_DEMO_ORIGIN ?? 'http://127.0.0.1:5173';
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) { console.error('Refusing non-loopback API.'); process.exit(2); }
if (typeof password !== 'string' || password.length < 15) { console.error('Set PSC_DEMO_PASSWORD (synthetic, 15+ chars).'); process.exit(2); }

const PEOPLE = [
  { email: 'classroom.demo@example.test', label: 'Fictional employment denial - Jordan', jurisdiction: 'Georgia', prefix: 'jordan', docs: [
    ['jordan-employment-denial.pdf', 'FICTIONAL DEMONSTRATION - Employment notice for Jordan. No real person or employer.'],
    ['jordan-background-report.pdf', 'FICTIONAL DEMONSTRATION - Background report summary for Jordan. Synthetic data only.'],
    ['jordan-next-steps.pdf', 'FICTIONAL DEMONSTRATION - Jordan next-step notes. No eligibility or outcome is decided.'],
  ]},
  { email: 'marcus.demo@example.test', label: 'Fictional court notice - Marcus', jurisdiction: 'Georgia', prefix: 'marcus', docs: [
    ['marcus-court-notice.pdf', 'FICTIONAL DEMONSTRATION - Court hearing notice for Marcus. Synthetic dates and location.'],
    ['marcus-hearing-instructions.pdf', 'FICTIONAL DEMONSTRATION - Hearing instructions for Marcus. Not legal advice.'],
    ['marcus-transport-plan.pdf', 'FICTIONAL DEMONSTRATION - Marcus transport and arrival plan. Synthetic only.'],
  ]},
  { email: 'taylor.demo@example.test', label: 'Fictional expungement inquiry - Taylor', jurisdiction: 'Nebraska', prefix: 'taylor', docs: [
    ['taylor-record-summary.pdf', 'FICTIONAL DEMONSTRATION - Record summary for Taylor. Not a real record.'],
    ['taylor-expungement-application.pdf', 'FICTIONAL DEMONSTRATION - Illustrative expungement application. No filing.'],
    ['taylor-clinic-questions.pdf', 'FICTIONAL DEMONSTRATION - Questions for a legal-aid clinic. Eligibility undecided.'],
  ]},
  { email: 'alex.demo@example.test', label: 'Fictional reentry plan - Alex', jurisdiction: 'Georgia', prefix: 'alex', docs: [
    ['alex-release-paperwork.pdf', 'FICTIONAL DEMONSTRATION - Release paperwork summary for Alex. Synthetic only.'],
    ['alex-reentry-directory.pdf', 'FICTIONAL DEMONSTRATION - Reentry resource directory. Providers need human verification.'],
    ['alex-action-plan.pdf', 'FICTIONAL DEMONSTRATION - Alex personal action plan. User-confirmed tasks only.'],
  ]},
  { email: 'morgan.demo@example.test', label: 'Fictional housing denial - Morgan', jurisdiction: 'Nebraska', prefix: 'morgan', docs: [
    ['morgan-rental-denial.pdf', 'FICTIONAL DEMONSTRATION - Rental denial letter for Morgan. No legal conclusion.'],
    ['morgan-housing-application.pdf', 'FICTIONAL DEMONSTRATION - Illustrative housing application. No submission.'],
    ['morgan-advocate-questions.pdf', 'FICTIONAL DEMONSTRATION - Questions for a housing advocate. No guarantee.'],
  ]},
  { email: 'cameron.demo@example.test', label: 'Fictional supervision requirements - Cameron', jurisdiction: 'Georgia', prefix: 'cameron', docs: [
    ['cameron-supervision-instructions.pdf', 'FICTIONAL DEMONSTRATION - Supervision instructions for Cameron. Synthetic only.'],
    ['cameron-appointment-notice.pdf', 'FICTIONAL DEMONSTRATION - Appointment notice for Cameron. Synthetic date/location.'],
    ['cameron-conditions-questions.pdf', 'FICTIONAL DEMONSTRATION - Questions about supervision conditions. Not legal advice.'],
  ]},
];

const jars = new Map();
function cookieHeader(email) { return [...jars.get(email)] .map(([k,v])=>`${k}=${v}`).join('; '); }
function absorb(email, response) {
  const jar=jars.get(email); const values=typeof response.headers.getSetCookie==='function'?response.headers.getSetCookie():(response.headers.get('set-cookie')?[response.headers.get('set-cookie')]:[]);
  for(const value of values){ if(!value)continue; const pair=value.split(';',1)[0]; const at=pair.indexOf('='); if(at>0)jar.set(pair.slice(0,at),pair.slice(at+1)); }
}
async function api(email, path, init={}) {
  const headers=new Headers(init.headers??{}); headers.set('Origin',origin); headers.set('Accept','application/json'); const c=cookieHeader(email); if(c)headers.set('Cookie',c);
  const response=await fetch(base+path,{...init,headers}); absorb(email,response); const text=await response.text(); let body=null; try{body=text?JSON.parse(text):null}catch{} return {response,body};
}
async function csrf(email){const r=await api(email,'/api/auth/csrf'); if(!r.response.ok||typeof r.body?.csrfToken!=='string')throw new Error(`csrf ${r.response.status}`); return r.body.csrfToken;}
async function login(email){
  jars.set(email,new Map());
  let token=await csrf(email);
  let sign=await api(email,'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','x-csrf-token':token},body:JSON.stringify({email,password})});
  if(sign.response.ok) return sign.body.csrfToken;
  if(sign.response.status!==401 && sign.response.status!==403) throw new Error('unexpected login failure ' + sign.response.status + ' for ' + email);
  const reg=await api(email,'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json','x-csrf-token':await csrf(email)},body:JSON.stringify({email,password})});
  if(reg.response.status===429) throw new Error('registration rate-limited for ' + email + '; wait for the normal window to reset. No bypass attempted.');
  if(!reg.response.ok && reg.response.status!==409 && reg.response.status!==403) throw new Error('register ' + email + ' ' + reg.response.status + ' ' + JSON.stringify(reg.body));
  token=await csrf(email);
  sign=await api(email,'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','x-csrf-token':token},body:JSON.stringify({email,password})});
  if(!sign.response.ok) throw new Error('login ' + email + ' ' + sign.response.status + ' ' + JSON.stringify(sign.body));
  return sign.body.csrfToken;
}
async function pdf(text){
  const doc=await PDFDocument.create(); const page=doc.addPage([612,792]); const font=await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('PROJECT SECOND CHANCE - FICTIONAL SYNTHETIC DOCUMENT',{x:50,y:735,size:10,font,color:rgb(0.08,0.18,0.3)});
  let line=''; const lines=[];
  for(const word of text.split(/\s+/)){ if((line+' '+word).trim().length>88){lines.push(line.trim());line=word;} else line+=' '+word; }
  if(line.trim())lines.push(line.trim());
  lines.forEach((value,i)=>page.drawText(value,{x:50,y:690-i*18,size:12,font,color:rgb(0.08,0.15,0.24)}));
  page.drawText('No real person, case, provider or outcome is represented.',{x:50,y:90,size:9,font,color:rgb(0.35,0.3,0.2)});
  return Buffer.from(await doc.save());
}
async function main(){
  let total=0;
  for(const person of PEOPLE){
    const token=await login(person.email);
    const list=await api(person.email,'/api/cases');
    const existing=Array.isArray(list.body?.cases)?list.body.cases:[];
    for(const item of existing){
      const del=await api(person.email,`/api/cases/${encodeURIComponent(item.id)}`,{method:'DELETE',headers:{'Content-Type':'application/json','x-csrf-token':token},body:JSON.stringify({confirm:true})});
      if(!del.response.ok && del.response.status!==404) throw new Error(`delete ${person.email} ${del.response.status}`);
    }
    const created=await api(person.email,'/api/cases',{method:'POST',headers:{'Content-Type':'application/json','x-csrf-token':token},body:JSON.stringify({label:person.label,jurisdiction:person.jurisdiction})});
    if(!created.response.ok) throw new Error(`create ${person.email} ${created.response.status}`);
    const caseId=created.body.case.id;
    for(const [name,text] of person.docs){
      const form=new FormData(); form.append('file',new Blob([await pdf(text)],{type:'application/pdf'}),name);
      const upload=await api(person.email,`/api/cases/${encodeURIComponent(caseId)}/documents`,{method:'POST',headers:{'x-csrf-token':token},body:form});
      if(upload.response.status!==201) throw new Error(`upload ${name} ${upload.response.status}`);
      total+=1;
    }
    const docs=await api(person.email,`/api/cases/${encodeURIComponent(caseId)}/documents`);
    if(!docs.response.ok||docs.body?.documents?.length!==3) throw new Error(`verification failed for ${person.email}`);
    console.log(`Seeded ${person.email}: one isolated fictional case, 3 PDFs.`);
  }
  if(total!==18) throw new Error(`expected 18 PDFs, got ${total}`);
  console.log('Verified 6 separate synthetic accounts, 6 isolated cases and 18 PDFs. No real records used.');
  console.log('Synthetic passphrase for all demo accounts: read from PSC_DEMO_PASSWORD; not printed.');
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exit(1);});

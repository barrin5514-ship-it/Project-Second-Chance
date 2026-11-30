// Fixed-count sampling, never retry-until-pass. Preserves every runner exit code.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
const label = process.argv[2];
const count = Number(process.argv[3] ?? 10);
const full = process.argv[4] === 'full';
if (!/^[a-z0-9-]+$/.test(label) || !Number.isInteger(count) || count < 1) throw new Error('label count [full]');
const root = resolve('.setup/tps6c-runtime', label);
mkdirSync(root, {recursive:true});
const results = [];
for (let i=1; i<=count; i++) {
  const runtime = join(root, `runtime-${i}`); mkdirSync(runtime, {recursive:true});
  const report = join(root, `run-${i}.json`);
  const args = ['node_modules/vitest/vitest.mjs', 'run',
    'apps/server/src/private/extractionContainment.test.ts',
    ...(full ? ['apps/server/src/private/extractionNativeIndependent.test.ts'] : ['-t', 'T-PS-6c']),
    '--no-cache','--maxWorkers=1','--reporter=json',`--outputFile=${report}`];
  let output = '';
  const started = Date.now();
  const exit = await new Promise((done,reject)=>{
    const p = spawn(process.execPath,args,{windowsHide:true, shell:false, env:{...process.env,TEMP:runtime,TMP:runtime},stdio:['ignore','pipe','pipe']});
    p.stdout.on('data',c=>output+=c); p.stderr.on('data',c=>output+=c);
    p.once('error',reject); p.once('close',(code,signal)=>done({code,signal}));
  });
  writeFileSync(join(root,`run-${i}.log`),output);
  let stats={};
  try {
    const r=JSON.parse(readFileSync(report,'utf8'));
    stats={tests:r.numTotalTests,passed:r.numPassedTests,failed:r.numFailedTests,pending:r.numPendingTests,
      failures:r.testResults.flatMap(f=>f.assertionResults.filter(a=>a.status==='failed').map(a=>({title:a.title,message:a.failureMessages[0]?.split('\n')[0]})))};
  } catch { stats={missingReport:true}; }
  const result={run:i,...exit,ms:Date.now()-started,...stats};
  results.push(result); console.log(JSON.stringify(result));
}
writeFileSync(join(root,'summary.json'),JSON.stringify({label,count,full,results},null,2)+'\n');
process.exitCode=results.some(r=>r.code!==0)?1:0;

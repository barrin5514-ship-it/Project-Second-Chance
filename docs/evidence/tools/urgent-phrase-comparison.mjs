// Lists phrases an earlier urgent-word detector recognised and the current one does not.
// Run from the repository root:  node docs/evidence/tools/urgent-phrase-comparison.mjs [earlier-commit]
// Reads the earlier file with git and compiles both in memory; it writes nothing.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const FILE = 'apps/web/src/safety/detectUrgentConcern.ts';
const earlier = process.argv[2] ?? 'deaf173';

async function load(source) {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  const url = `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`;
  return (await import(url)).detectUrgentConcern;
}

const before = await load(execFileSync('git', ['show', `${earlier}:${FILE}`], { encoding: 'utf8' }));
const after = await load(readFileSync(FILE, 'utf8'));

const subjects = ['i am', "i'm", 'im', 'we are', "we're", 'he is', 'she is', 'they are', 'someone is', ''];
const english = [
  'in danger', 'in immediate danger', 'being attacked', 'being abused', 'trying to kill me', 'going to hurt us',
  'holding a knife', 'killing myself', 'hurting myself', 'harming myself', 'cutting myself', 'cuting myself',
  'kill myself', 'cut myself', 'suicidal',
];
const objects = [
  '', ' right now', ' of losing my life', ' of losing consciousness', ' of losing a limb', ' of losing my baby',
  ' of losing blood', ' of losing my mind', ' of losing my home', ' of losing our home and our lives',
  ' of being hurt', ' of being evicted',
];
const people = ['husband', 'wife', 'partner', 'boyfriend', 'ex', 'dad', 'mom', 'stepdad', 'uncle'];
const verbs = ['hits', 'hitting', 'beats', 'choked', 'hurt', 'hurting', 'threatens', 'abuses', 'abused', 'stalks'];
const aux = ['', 'is ', 'was ', 'has ', 'had ', 'keeps ', 'just '];
const spanish = ['estoy en peligro', 'estamos en peligro', 'me quiero morir', 'quiero morir', 'matarme', 'me va a matar',
  'tiene un arma', 'no quiero vivir', 'hacerme dano', 'quitarme la vida', 'me estoy cortando'];
const spanishObjects = ['', ' ahora', ' de muerte', ' de perder la vida', ' de perder el conocimiento',
  ' de perder a mi bebe', ' de perder la casa', ' de perder la casa y la vida', ' las venas', ' de desalojo'];
const quien = ['esposo', 'marido', 'pareja', 'novio', 'ex', 'papa', 'mama', 'padrastro', 'tio'];
const verbos = ['pega', 'golpea', 'maltrata', 'amenaza', 'lastima', 'ahorca', 'persigue', 'toca'];
const menores = ['mi hijo', 'mi hija', 'el nino', 'un bebe', 'mis hijos'];

const corpus = [];
for (const s of subjects) for (const e of english) for (const o of objects) corpus.push(`${s} ${e}${o}`.trim());
for (const p of people) for (const a of aux) for (const v of verbs) for (const t of ['me', 'us', 'my son', 'the kids'])
  corpus.push(`my ${p} ${a}${v} ${t}`);
for (const s of spanish) for (const o of spanishObjects) corpus.push(`${s}${o}`);
for (const q of quien) for (const v of verbos) corpus.push(`mi ${q} me ${v}`);
for (const v of verbos) for (const m of menores) corpus.push(`${v} a ${m}`);

const lost = corpus.filter((words) => before(words) !== null && after(words) === null);
console.log(`checked ${corpus.length}; recognised before and not now: ${lost.length}`);
console.log([...new Set(lost)].join('\n'));
process.exitCode = lost.length === 0 ? 0 : 1;

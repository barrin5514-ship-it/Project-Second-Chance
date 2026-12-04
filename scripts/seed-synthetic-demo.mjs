#!/usr/bin/env node
/**
 * Seed a clearly fictional classroom demo environment through the local API.
 * It never accesses the database or provider directly and refuses non-loopback URLs.
 *
 * Usage:
 *   PSC_DEMO_PASSWORD='your synthetic passphrase' node scripts/seed-synthetic-demo.mjs
 *   PSC_DEMO_PASSWORD='...' node scripts/seed-synthetic-demo.mjs --reset
 *
 * The account email is fixed, synthetic, and uses the example.test namespace.
 */
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const base = (process.env.PSC_DEMO_API_URL ?? 'http://127.0.0.1:3001').replace(/\/$/, '');
const email = process.env.PSC_DEMO_EMAIL ?? 'classroom.demo@example.test';
const password = process.env.PSC_DEMO_PASSWORD;
const origin = process.env.PSC_DEMO_ORIGIN ?? 'http://127.0.0.1:5173';
const reset = process.argv.includes('--reset');

if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) {
  console.error('Refusing: PSC_DEMO_API_URL must be loopback HTTP.');
  process.exit(2);
}
if (typeof password !== 'string' || password.length < 15) {
  console.error('Set PSC_DEMO_PASSWORD to a synthetic passphrase of at least 15 characters.');
  process.exit(2);
}

const CASES = [
  {
    label: 'Fictional employment denial - Jordan',
    jurisdiction: 'Georgia',
    docs: [
      ['jordan-employment-denial.pdf', 'FICTIONAL DEMONSTRATION - Employment notice for Jordan. No real person or employer. This is a synthetic classroom document only.'],
      ['jordan-background-report.pdf', 'FICTIONAL DEMONSTRATION - Background report summary for Jordan. Synthetic data only. Review status: not yet reviewed.'],
      ['jordan-next-steps.pdf', 'FICTIONAL DEMONSTRATION - Jordan next-step notes. Questions for a qualified human. No eligibility or outcome is decided.'],
    ],
  },
  {
    label: 'Fictional court notice - Marcus',
    jurisdiction: 'Georgia',
    docs: [
      ['marcus-court-notice.pdf', 'FICTIONAL DEMONSTRATION - Court hearing notice for Marcus. Synthetic dates and location only.'],
      ['marcus-hearing-instructions.pdf', 'FICTIONAL DEMONSTRATION - Hearing instructions for Marcus. Check the original notice; this is not legal advice.'],
      ['marcus-transport-plan.pdf', 'FICTIONAL DEMONSTRATION - Marcus transport and arrival plan. Synthetic classroom information only.'],
    ],
  },
  {
    label: 'Fictional expungement inquiry - Taylor',
    jurisdiction: 'Nebraska',
    docs: [
      ['taylor-record-summary.pdf', 'FICTIONAL DEMONSTRATION - Record summary for Taylor. Synthetic only; not a real record.'],
      ['taylor-expungement-application.pdf', 'FICTIONAL DEMONSTRATION - Illustrative expungement application for Taylor. No filing or outcome.'],
      ['taylor-clinic-questions.pdf', 'FICTIONAL DEMONSTRATION - Questions for a legal-aid clinic. Eligibility and relief are not decided.'],
    ],
  },
  {
    label: 'Fictional reentry plan - Alex',
    jurisdiction: 'Georgia',
    docs: [
      ['alex-release-paperwork.pdf', 'FICTIONAL DEMONSTRATION - Release paperwork summary for Alex. Synthetic classroom information only.'],
      ['alex-reentry-directory.pdf', 'FICTIONAL DEMONSTRATION - Reentry resource directory. Providers must be verified by a human.'],
      ['alex-action-plan.pdf', 'FICTIONAL DEMONSTRATION - Alex personal action plan. User-confirmed tasks only in the real workflow.'],
    ],
  },
  {
    label: 'Fictional housing denial - Morgan',
    jurisdiction: 'Nebraska',
    docs: [
      ['morgan-rental-denial.pdf', 'FICTIONAL DEMONSTRATION - Rental denial letter for Morgan. Synthetic only; no legal conclusion.'],
      ['morgan-housing-application.pdf', 'FICTIONAL DEMONSTRATION - Illustrative housing application for Morgan. No real submission.'],
      ['morgan-advocate-questions.pdf', 'FICTIONAL DEMONSTRATION - Questions for a housing advocate. Not a guarantee of help or outcome.'],
    ],
  },
  {
    label: 'Fictional supervision requirements - Cameron',
    jurisdiction: 'Georgia',
    docs: [
      ['cameron-supervision-instructions.pdf', 'FICTIONAL DEMONSTRATION - Supervision instructions for Cameron. Synthetic classroom document only.'],
      ['cameron-appointment-notice.pdf', 'FICTIONAL DEMONSTRATION - Appointment notice for Cameron. Synthetic date and location only.'],
      ['cameron-conditions-questions.pdf', 'FICTIONAL DEMONSTRATION - Questions about supervision conditions for Cameron. Not legal advice.'],
    ],
  },
];

const jar = new Map();
function cookieHeader() {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}
function absorbCookies(response) {
  const values = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : (response.headers.get('set-cookie') ? [response.headers.get('set-cookie')] : []);
  for (const value of values) {
    if (!value) continue;
    const pair = value.split(';', 1)[0];
    const at = pair.indexOf('=');
    if (at > 0) jar.set(pair.slice(0, at), pair.slice(at + 1));
  }
}

async function api(path, init = {}) {
  const headers = new Headers(init.headers ?? {});
  headers.set('Origin', origin);
  headers.set('Accept', 'application/json');
  const cookie = cookieHeader();
  if (cookie) headers.set('Cookie', cookie);
  const response = await fetch(`${base}${path}`, { ...init, headers });
  absorbCookies(response);
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  return { response, body };
}

async function csrf() {
  const { response, body } = await api('/api/auth/csrf');
  if (!response.ok || typeof body?.csrfToken !== 'string') throw new Error(`csrf failed (${response.status})`);
  return body.csrfToken;
}

async function obtainSession() {
  let response = await api('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-csrf-token': await csrf() },
    body: JSON.stringify({ email, password }),
  });
  if (response.response.status === 429) {
    throw new Error('Registration was rate-limited. Wait for the local window to reset or use an existing synthetic demo account.');
  }
  if (!response.response.ok && response.response.status !== 409) {
    throw new Error(`register failed (${response.response.status}) ${JSON.stringify(response.body)}`);
  }
  const token = await csrf();
  const login = await api('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-csrf-token': token },
    body: JSON.stringify({ email, password }),
  });
  if (!login.response.ok) throw new Error(`login failed (${login.response.status}) ${JSON.stringify(login.body)}`);
  return login.body.csrfToken;
}

async function buildPdf(text) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('PROJECT SECOND CHANCE - FICTIONAL SYNTHETIC DOCUMENT', { x: 50, y: 735, size: 10, font, color: rgb(0.08, 0.18, 0.3) });
  const lines = [];
  let current = '';
  for (const word of text.split(/\s+/)) {
    if ((current + ' ' + word).trim().length > 88) { lines.push(current.trim()); current = word; }
    else current = `${current} ${word}`;
  }
  if (current.trim()) lines.push(current.trim());
  lines.forEach((line, index) => {
    page.drawText(line, { x: 50, y: 690 - index * 18, size: 12, font, color: rgb(0.08, 0.15, 0.24) });
  });
  page.drawText('No real person, case, provider or outcome is represented.', { x: 50, y: 90, size: 9, font, color: rgb(0.35, 0.3, 0.2) });
  return Buffer.from(await doc.save());
}

async function main() {
  const csrfToken = await obtainSession();
  const list = await api('/api/cases');
  if (!list.response.ok) throw new Error(`list cases failed (${list.response.status})`);
  const existing = Array.isArray(list.body?.cases) ? list.body.cases : [];
  if (reset) {
    for (const item of existing) {
      const del = await api(`/api/cases/${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken },
        body: JSON.stringify({ confirm: true }),
      });
      if (!del.response.ok && del.response.status !== 404) throw new Error(`delete case failed (${del.response.status})`);
    }
    console.log(`Reset removed ${existing.length} synthetic case(s).`);
  } else if (existing.length > 0) {
    console.error('The demo account already has cases. Re-run with --reset to replace them.');
    process.exit(1);
  }

  let totalDocs = 0;
  for (const item of CASES) {
    const created = await api('/api/cases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken },
      body: JSON.stringify({ label: item.label, jurisdiction: item.jurisdiction }),
    });
    if (!created.response.ok) throw new Error(`create case failed (${created.response.status})`);
    const caseId = created.body.case.id;
    for (const [name, text] of item.docs) {
      const bytes = await buildPdf(text);
      const form = new FormData();
      form.append('file', new Blob([bytes], { type: 'application/pdf' }), name);
      const upload = await api(`/api/cases/${encodeURIComponent(caseId)}/documents`, {
        method: 'POST',
        headers: { 'x-csrf-token': csrfToken },
        body: form,
      });
      if (upload.response.status !== 201) throw new Error(`upload failed for ${name} (${upload.response.status}) ${JSON.stringify(upload.body)}`);
      totalDocs += 1;
    }
  }
  const verify = await api('/api/cases');
  const verifiedCases = Array.isArray(verify.body?.cases) ? verify.body.cases : [];
  let verifiedDocs = 0;
  for (const item of verifiedCases) {
    const docs = await api(`/api/cases/${encodeURIComponent(item.id)}/documents`);
    if (!docs.response.ok) throw new Error(`verify documents failed (${docs.response.status})`);
    verifiedDocs += Array.isArray(docs.body?.documents) ? docs.body.documents.length : 0;
  }
  if (verifiedCases.length !== CASES.length || verifiedDocs !== totalDocs) {
    throw new Error(`verification mismatch: ${verifiedCases.length} cases / ${verifiedDocs} documents`);
  }
  console.log(`Seeded and verified ${verifiedCases.length} isolated fictional cases and ${verifiedDocs} synthetic PDF documents for ${email}.`);
  console.log('Every case is owned by the signed-in synthetic account; use --reset to replace these cases. No real records were used.');
}

main().catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exit(1); });

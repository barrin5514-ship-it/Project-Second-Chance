#!/usr/bin/env node
/**
 * Produce the owner-approved Myra introduction as a local MP4 using Anam's
 * avatar-video render API with the saved persona. The API key is read from the
 * owner env file via ANAM_ENV_PATH and is never printed or written.
 *
 * This creates exactly ONE render, uses the existing plan allowance, polls,
 * downloads the MP4, verifies a non-trivial video file, then deletes the
 * provider-side video content. It never starts an interactive session.
 *
 * Usage:
 *   ANAM_ENV_PATH=<owner env file> node scripts/create-myra-intro-video.mjs --out <file.mp4>
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'dotenv';

const outAt = process.argv.indexOf('--out');
const out = outAt >= 0 ? process.argv[outAt + 1] : null;
const envPath = process.env.ANAM_ENV_PATH;
if (!out) { console.error('Usage: ... --out <file.mp4>'); process.exit(2); }
if (!envPath || !existsSync(envPath)) { console.error('ANAM_ENV_PATH must point at the owner env file.'); process.exit(2); }

let env;
try { env = parse(readFileSync(envPath)); } catch { console.error('Could not read the owner env file.'); process.exit(2); }
const key = typeof env.ANAM_API_KEY === 'string' && env.ANAM_API_KEY.trim().length > 0 ? env.ANAM_API_KEY.trim() : null;
const personaId = typeof env.ANAM_PERSONA_ID === 'string' && env.ANAM_PERSONA_ID.trim().length > 0 ? env.ANAM_PERSONA_ID.trim() : null;
if (!key) { console.error('No Anam API key found in the owner env file.'); process.exit(2); }
if (personaId !== 'e2e06a71-3bef-40c6-abe3-629c212c01e8') {
  console.error('Expected the owner-approved saved persona e2e06a71-3bef-40c6-abe3-629c212c01e8; refusing another persona.');
  process.exit(2);
}

const SCRIPT = [
  "Hello, I'm Myra. Welcome to Project Second Chance.",
  "Whether you're navigating the criminal justice system, rebuilding your life after incarceration, facing employment barriers, or struggling to understand important legal documents, we're here to offer clarity and support.",
  "You don't need to understand complicated legal language or be comfortable with technology. You can simply talk to me, and we can work through things together, one step at a time.",
  "I'm not an attorney, but I can help you understand information, explore resources and find qualified legal assistance.",
  "Whenever you're ready, we can get started.",
].join(' ');

const base = 'https://api.anam.ai/v1';
const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json' };

async function readJson(response) {
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  return body;
}

const createResponse = await fetch(`${base}/avatar-videos`, {
  method: 'POST',
  headers: { ...headers, 'Idempotency-Key': `psc-myra-intro-${Date.now()}` },
  body: JSON.stringify({
    script: SCRIPT,
    personaId,
    metadata: { purpose: 'project-second-chance-landing-introduction', synthetic: true },
    retentionSeconds: 3600,
  }),
});
const created = await readJson(createResponse);
if (createResponse.status !== 202 || created === null || typeof created.id !== 'string') {
  console.error('Avatar-video render was not accepted.', createResponse.status, created?.error ?? created?.message ?? 'no detail');
  process.exit(1);
}
const id = created.id;
const location = createResponse.headers.get('location') ?? `/v1/avatar-videos/${id}`;
console.log('Render accepted:', id, 'status:', created.status);
let video = created;
let final = null;
for (let attempt = 0; attempt < 60; attempt += 1) {
  await new Promise((resolve) => setTimeout(resolve, 5000));
  const poll = await fetch(location.startsWith('http') ? location : `https://api.anam.ai${location}`, { headers });
  video = await readJson(poll);
  if (!poll.ok || video === null) { console.error('Status check failed.', poll.status, video?.error ?? 'no detail'); process.exit(1); }
  console.log('Render status:', video.status, video.durationSeconds ?? '');
  if (video.status === 'completed' || video.status === 'failed' || video.status === 'cancelled') { final = video; break; }
}
if (final === null || final.status !== 'completed' || final.content?.available !== true || typeof final.content?.url !== 'string') {
  console.error('Render did not complete with downloadable content.', final?.status ?? 'timeout', final?.failure?.code ?? '', final?.failure?.message ?? '');
  process.exit(1);
}
const download = await fetch(final.content.url);
if (!download.ok) { console.error('Could not download rendered video.', download.status); process.exit(1); }
const bytes = Buffer.from(await download.arrayBuffer());
if (bytes.length < 100_000) { console.error('Rendered video is implausibly small.', bytes.length); process.exit(1); }
writeFileSync(out, bytes);
console.log('Saved local introduction video:', out, 'bytes:', bytes.length);
// Minimize provider-side retention after local download.
const del = await fetch(`${base}/avatar-videos/${id}`, { method: 'DELETE', headers });
console.log('Provider video content deletion status:', del.status);
console.log('No interactive session was started. Existing plan allowance only; no purchase or overage.');

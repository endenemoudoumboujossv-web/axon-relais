import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from './server.mjs';
import { createAgentRuntime } from './agents-core.mjs';

const rootDir = path.dirname(new URL(import.meta.url).pathname);
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'axon-agents-test-'));
let current = new Date('2026-12-27T10:00:00.000Z');
const testEnv = {};
let fetchCalls = [];
const fakeFetch = async (url, init) => {
  fetchCalls.push({ url: String(url), init });
  return { ok: true, status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: '1. Cadrer la mission. 2. Executer. 3. Joindre une preuve. 4. Verifier.' }] } }] }) };
};
const runtime = createAgentRuntime({ rootDir, dataDir, env: testEnv, now: () => current, fetchImpl: fakeFetch });
const server = createAppServer({ dataDir, agentRuntime: runtime });
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
let passed = 0;
let failed = 0;

async function test(name, fn) {
  try { await fn(); passed += 1; console.log('PASS  ' + name); }
  catch (error) { failed += 1; console.error('FAIL  ' + name + '\n      ' + error.message); }
}
async function request(pathname, options = {}) {
  const response = await fetch(base + pathname, options);
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { response, status: response.status, text, json, headers: response.headers };
}
const postJson = (pathname, payload) => request(pathname, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });

let firstMissionId = '';
let secondMissionId = '';

try {
  await test('agents: 7 roles et 10 fournisseurs, aucun faux actif', async () => {
    const r = await request('/api/agents');
    assert.equal(r.status, 200);
    assert.equal(r.json.agents.length, 7);
    assert.equal(r.json.providers.length, 10);
    assert.equal(r.json.providers.find((p) => p.id === 'gemini').status, 'needs_key');
    assert.equal(r.json.providers.find((p) => p.id === 'twin').status, 'active_whatsapp');
    assert.equal(r.json.providers.find((p) => p.id === 'local').status, 'active_local');
  });

  await test('opportunites: 13 fiches datees et disclaimer present', async () => {
    const r = await request('/api/opportunities');
    assert.equal(r.status, 200);
    assert.equal(r.json.items.length, 13);
    assert.match(r.json.disclaimer, /Aucune garantie/i);
    assert.ok(r.json.items.every((item) => item.checked === '2026-12-27' && item.url.startsWith('https://')));
  });

  await test('statut: mode local-first, pas de 24/7 actif sans boucle', async () => {
    const r = await request('/api/agent/status');
    assert.equal(r.status, 200);
    assert.equal(r.json.mode, 'local-first');
    assert.equal(r.json.alwaysOn, false);
    assert.equal(r.json.scheduler.running, false);
  });

  await test('mission refusee si titre vide', async () => {
    const r = await postJson('/api/missions', { title: ' ', objective: 'Objectif assez long', expectedProof: 'Capture ecran' });
    assert.equal(r.status, 400);
    assert.match(r.json.error, /titre/i);
  });

  await test('mission refusee si preuve attendue absente', async () => {
    const r = await postJson('/api/missions', { title: 'Mission test', objective: 'Objectif assez long', expectedProof: '' });
    assert.equal(r.status, 400);
    assert.match(r.json.error, /preuve/i);
  });

  await test('mission refusee si opportunite inconnue', async () => {
    const r = await postJson('/api/missions', { title: 'Mission test', objective: 'Objectif assez long', expectedProof: 'Capture ecran', opportunityId: 'inconnue' });
    assert.equal(r.status, 400);
    assert.match(r.json.error, /Opportunite inconnue/i);
  });

  await test('mission valide creee en a_verifier', async () => {
    const r = await postJson('/api/missions', { title: 'Tester Qmee', objective: 'Verifier le seuil de retrait PayPal et consigner la source.', expectedProof: 'Lien et capture du seuil affiche', opportunityId: 'qmee' });
    assert.equal(r.status, 201);
    assert.match(r.json.mission.id, /^[0-9a-f-]{36}$/i);
    assert.equal(r.json.mission.status, 'a_verifier');
    firstMissionId = r.json.mission.id;
  });

  await test('transition directe a_verifier vers fait refusee', async () => {
    const r = await postJson('/api/missions/' + firstMissionId + '/status', { status: 'fait', proof: 'Capture' });
    assert.equal(r.status, 409);
  });

  await test('mission demarree', async () => {
    const r = await postJson('/api/missions/' + firstMissionId + '/status', { status: 'en_cours' });
    assert.equal(r.status, 200);
    assert.equal(r.json.mission.status, 'en_cours');
  });

  await test('fait sans preuve refuse', async () => {
    const r = await postJson('/api/missions/' + firstMissionId + '/status', { status: 'fait', proof: '   ' });
    assert.equal(r.status, 400);
    assert.match(r.json.error, /Preuve requise/i);
  });

  await test('fait avec preuve accepte', async () => {
    const r = await postJson('/api/missions/' + firstMissionId + '/status', { status: 'fait', proof: 'Seuil aucun minimum confirme sur la page Qmee le 27/12/2026.' });
    assert.equal(r.status, 200);
    assert.equal(r.json.mission.status, 'fait');
    assert.match(r.json.mission.proof, /Qmee/);
  });

  await test('mission terminee non reversible', async () => {
    const r = await postJson('/api/missions/' + firstMissionId + '/status', { status: 'en_cours' });
    assert.equal(r.status, 409);
  });

  await test('blocage sans motif refuse', async () => {
    const r = await postJson('/api/missions', { title: 'Verifier Freecash', objective: 'Controler les conditions du premier retrait.', expectedProof: 'Capture des conditions' });
    assert.equal(r.status, 201);
    secondMissionId = r.json.mission.id;
    const b = await postJson('/api/missions/' + secondMissionId + '/status', { status: 'bloque', blocker: '' });
    assert.equal(b.status, 400);
    assert.match(b.json.error, /blocage/i);
  });

  await test('blocage avec motif accepte', async () => {
    const r = await postJson('/api/missions/' + secondMissionId + '/status', { status: 'bloque', blocker: 'Page indisponible depuis le reseau local.' });
    assert.equal(r.status, 200);
    assert.equal(r.json.mission.status, 'bloque');
  });

  await test('tick: une mission en cours arrive a echeance', async () => {
    const r = await postJson('/api/missions', { title: 'Verifier AttaPoll', objective: 'Lire le seuil et le delai de paiement.', expectedProof: 'Lien officiel et capture' });
    assert.equal(r.status, 201);
    current = new Date(current.getTime() + 16 * 60 * 1000);
    const t = await postJson('/api/tick', {});
    assert.equal(t.status, 200);
    assert.equal(t.json.checked, 1);
    assert.ok(t.json.ticks >= 1);
  });

  await test('persistance JSON rechargee par un nouveau runtime', async () => {
    const fresh = createAgentRuntime({ rootDir, dataDir, env: testEnv, now: () => current, fetchImpl: fakeFetch });
    assert.equal(fresh.loadState().missions.length, 3);
    assert.equal(fresh.loadState().missions.find((m) => m.id === firstMissionId).status, 'fait');
  });

  await test('page niche servie avec catalogue et mission', async () => {
    const r = await request('/niche.html');
    assert.equal(r.status, 200);
    assert.match(r.text, /Emplois en ligne/);
    assert.match(r.text, /niche.js/);
  });

  await test('page agents servie avec registre et limites', async () => {
    const r = await request('/agents.html');
    assert.equal(r.status, 200);
    assert.match(r.text, /Rôles agentiques/);
    assert.match(r.text, /agents.js/);
  });

  await test('page gnose servie avec toutes les sections', async () => {
    const r = await request('/gnose.html');
    assert.equal(r.status, 200);
    assert.match(r.text, /AXON GNOSE NEXUS CORP BY SETPROM/);
    assert.match(r.text, /Cours gratuits/);
    assert.match(r.text, /gnose.js/);
  });

  await test('donnees gnose valides et sans diplome maison', async () => {
    const r = await request('/gnose.json');
    assert.equal(r.status, 200);
    assert.equal(r.json.courses.length, 8);
    assert.equal(r.json.certifications.length, 5);
    assert.equal(r.json.portfolio.length, 13);
    assert.match(r.json.legalNotice, /aucun diplôme national/i);
  });

  await test('scripts frontend servis', async () => {
    const n = await request('/niche.js');
    const a = await request('/agents.js');
    assert.equal(n.status, 200);
    assert.equal(a.status, 200);
    assert.match(n.headers.get('content-type'), /javascript/);
    assert.match(a.headers.get('content-type'), /javascript/);
  });

  await test('route data non exposee', async () => {
    const r = await request('/data/state.json');
    assert.equal(r.status, 404);
  });

  await test('boucle: running vrai puis faux', async () => {
    runtime.startLoop(60000);
    assert.equal(runtime.getStatus().alwaysOn, true);
    runtime.stopLoop();
    assert.equal(runtime.getStatus().alwaysOn, false);
  });

  await test('Gemini sans cle: 503 et aucun appel simule', async () => {
    fetchCalls = [];
    const r = await postJson('/api/ai/plan', { task: 'Preparer un plan pour verifier Qmee sans promesse de gain.' });
    assert.equal(r.status, 503);
    assert.match(r.json.error, /GEMINI_API_KEY absente/i);
    assert.equal(fetchCalls.length, 0);
  });

  await test('Gemini avec cle factice: adaptateur testee avec faux fournisseur', async () => {
    testEnv.GEMINI_API_KEY = 'fake-test-key-not-secret';
    const r = await postJson('/api/ai/plan', { task: 'Preparer un plan pour verifier Qmee sans promesse de gain.' });
    assert.equal(r.status, 200);
    assert.equal(r.json.provider, 'gemini');
    assert.match(r.json.plan, /preuve/i);
    assert.equal(fetchCalls.length, 1);
    assert.match(fetchCalls[0].url, /generativelanguage\.googleapis\.com/);
    delete testEnv.GEMINI_API_KEY;
  });
} finally {
  await new Promise((resolve) => server.close(resolve));
  runtime.stopLoop();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log('\nRESULTAT AGENTS: ' + passed + ' PASS / ' + failed + ' FAIL');
if (failed) process.exitCode = 1;

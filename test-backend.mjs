import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer, loadConnectors } from './server.mjs';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'axon-relais-test-'));
const server = createAppServer({ dataDir });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${name}`);
    console.error(`      ${error.message}`);
  }
}

async function request(pathname, options = {}) {
  const response = await fetch(`${base}${pathname}`, options);
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { response, status: response.status, text, json, headers: response.headers };
}

const postJson = (pathname, payload) => request(pathname, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: typeof payload === 'string' ? payload : JSON.stringify(payload)
});

try {
  let connectorsCount = 0;
  let firstMessageId = '';

  await test('health répond 200 en JSON', async () => {
    const r = await request('/api/health');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /application\/json/);
    assert.equal(r.json.name, 'AXON RELAIS');
    assert.equal(r.json.status, 'ok');
    assert.equal(r.json.mode, 'demo');
    assert.equal(r.json.externalCallsEnabled, false);
  });

  await test('registre des connecteurs : 19 services chargés', async () => {
    const r = await request('/api/connectors');
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.json));
    connectorsCount = r.json.length;
    assert.equal(connectorsCount, 19);
    assert.equal(connectorsCount, loadConnectors().length);
  });

  await test('Snapchat est marqué indisponible, pas connecté', async () => {
    const r = await request('/api/connectors');
    const snapchat = r.json.find(item => item.id === 'snapchat');
    assert.ok(snapchat);
    assert.equal(snapchat.status, 'unavailable');
    assert.match(snapchat.missing, /officielle|messagerie/i);
  });

  await test('les IA sans clé sont marquées clé requise', async () => {
    const r = await request('/api/connectors');
    for (const id of ['gemini','chatgpt','claude','perplexity','grok']) {
      assert.equal(r.json.find(item => item.id === id)?.status, 'not_configured');
    }
  });

  await test('page index servie avec le titre AXON RELAIS', async () => {
    const r = await request('/');
    assert.equal(r.status, 200);
    assert.match(r.text, /AXON RELAIS/);
    assert.match(r.text, /Plusieurs IA/);
  });

  await test('page messages servie', async () => {
    const r = await request('/messages.html');
    assert.equal(r.status, 200);
    assert.match(r.text, /Boîte de démonstration/);
  });

  await test('page connexions servie', async () => {
    const r = await request('/connexions.html');
    assert.equal(r.status, 200);
    assert.match(r.text, /Registre des connexions/);
  });

  await test('feuille de style servie en text/css', async () => {
    const r = await request('/styles.css');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /text\/css/);
    assert.match(r.text, /--mint/);
  });

  await test('module frontend servi et contient les appels API', async () => {
    const r = await request('/app.js');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /javascript/);
    assert.match(r.text, /\/api\/deliberate/);
  });

  await test('connecteurs statiques accessibles pour GitHub Pages', async () => {
    const r = await request('/connectors.json');
    assert.equal(r.status, 200);
    assert.equal(JSON.parse(r.text).length, connectorsCount);
  });

  await test('délibération valide : 200 et mode démo', async () => {
    const r = await postJson('/api/deliberate', {
      question: 'Comment prioriser les corrections sans promettre de revenus ?',
      providers: ['twin','gemini','claude'],
      objective: 'décider'
    });
    assert.equal(r.status, 200);
    assert.equal(r.json.mode, 'demo');
    assert.equal(r.json.demo, true);
    assert.match(r.json.notice, /aucune IA externe/i);
    assert.equal(r.json.providers.length, 3);
  });

  await test('délibération : synthèse structurée avec risques', async () => {
    const r = await postJson('/api/deliberate', {
      question: 'Auditer les promesses de la page ThermoScanAI.',
      providers: ['twin','chatgpt'],
      objective: 'auditer'
    });
    assert.equal(r.status, 200);
    assert.equal(typeof r.json.synthesis.decision, 'string');
    assert.ok(Array.isArray(r.json.synthesis.risks));
    assert.ok(r.json.synthesis.risks.length >= 2);
    assert.equal(typeof r.json.synthesis.nextStep, 'string');
  });

  await test('délibération : fournisseurs non interrogés, jamais inventés', async () => {
    const r = await postJson('/api/deliberate', {
      question: 'Vérifier une affirmation sur les diagnostics.',
      providers: ['gemini','grok'],
      objective: 'vérifier'
    });
    assert.equal(r.status, 200);
    for (const provider of r.json.providers) {
      assert.match(provider.statusLabel, /Non interrogé/i);
    }
  });

  await test('délibération : question vide refusée 400 en français', async () => {
    const r = await postJson('/api/deliberate', { question: '   ', providers: ['twin'] });
    assert.equal(r.status, 400);
    assert.match(r.json.error, /question/i);
  });

  await test('délibération : question trop courte refusée', async () => {
    const r = await postJson('/api/deliberate', { question: 'abc', providers: ['twin'] });
    assert.equal(r.status, 400);
  });

  await test('délibération : aucun participant refusé', async () => {
    const r = await postJson('/api/deliberate', { question: 'Question suffisamment longue', providers: [] });
    assert.equal(r.status, 400);
    assert.match(r.json.error, /participant/i);
  });

  await test('délibération : fournisseur inconnu refusé', async () => {
    const r = await postJson('/api/deliberate', { question: 'Question suffisamment longue', providers: ['inconnu'] });
    assert.equal(r.status, 400);
    assert.match(r.json.error, /inconnu/i);
  });

  await test('délibération : JSON invalide refusé', async () => {
    const r = await postJson('/api/deliberate', '{mauvais json');
    assert.equal(r.status, 400);
    assert.match(r.json.error, /JSON invalide/i);
  });

  await test('messages : boîte initialement vide', async () => {
    const r = await request('/api/messages');
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.json.messages));
    assert.equal(r.json.count, 0);
  });

  await test('message : canal inconnu refusé', async () => {
    const r = await postJson('/api/messages', { channel: 'inconnu', author: 'Test', body: 'Bonjour' });
    assert.equal(r.status, 400);
    assert.match(r.json.error, /canal/i);
  });

  await test('message : auteur vide refusé', async () => {
    const r = await postJson('/api/messages', { channel: 'import-manuel', author: '', body: 'Bonjour' });
    assert.equal(r.status, 400);
    assert.match(r.json.error, /contact/i);
  });

  await test('message : corps vide refusé', async () => {
    const r = await postJson('/api/messages', { channel: 'import-manuel', author: 'Test', body: '' });
    assert.equal(r.status, 400);
    assert.match(r.json.error, /message/i);
  });

  await test('message : corps trop long refusé', async () => {
    const r = await postJson('/api/messages', { channel: 'import-manuel', author: 'Test', body: 'x'.repeat(2001) });
    assert.equal(r.status, 400);
  });

  await test('message valide : 201, UUID et statut démo', async () => {
    const r = await postJson('/api/messages', {
      channel: 'import-manuel',
      author: 'Client démo',
      body: 'Bonjour, je souhaite tester la boîte unique.'
    });
    assert.equal(r.status, 201);
    assert.match(r.json.message.id, /^[0-9a-f-]{36}$/i);
    assert.equal(r.json.message.status, 'demo');
    firstMessageId = r.json.message.id;
  });

  await test('message valide : persistance NDJSON', async () => {
    const file = path.join(dataDir, 'messages.ndjson');
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean);
    assert.equal(lines.length, 1);
    assert.equal(JSON.parse(lines[0]).id, firstMessageId);
  });

  await test('message valide : relu par GET', async () => {
    const r = await request('/api/messages');
    assert.equal(r.status, 200);
    assert.equal(r.json.count, 1);
    assert.equal(r.json.messages[0].id, firstMessageId);
    assert.equal(r.json.messages[0].author, 'Client démo');
  });

  await test('messages : le plus récent arrive en premier', async () => {
    await postJson('/api/messages', { channel: 'whatsapp-business', author: 'Second contact', body: 'Deuxième message.' });
    const r = await request('/api/messages');
    assert.equal(r.json.count, 2);
    assert.equal(r.json.messages[0].author, 'Second contact');
  });

  await test('route API inconnue : 404 JSON', async () => {
    const r = await request('/api/inconnue');
    assert.equal(r.status, 404);
    assert.match(r.headers.get('content-type'), /application\/json/);
    assert.match(r.json.error, /inconnue/i);
  });

  await test('fichier de données non exposé publiquement', async () => {
    const r = await request('/data/messages.ndjson');
    assert.equal(r.status, 404);
  });

  await test('méthode non autorisée sur page statique : 405', async () => {
    const r = await request('/index.html', { method: 'POST' });
    assert.equal(r.status, 405);
  });

  await test('HEAD sur la page d’accueil : 200 sans corps', async () => {
    const r = await request('/', { method: 'HEAD' });
    assert.equal(r.status, 200);
    assert.equal(r.text, '');
  });

  await test('fichier absent : 404', async () => {
    const r = await request('/fichier-absent.html');
    assert.equal(r.status, 404);
  });

  await test('tentative de traversée de chemin bloquée', async () => {
    const r = await request('/..%2F..%2Fetc%2Fpasswd');
    assert.ok([403, 404].includes(r.status));
  });
} finally {
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(dataDir, { recursive: true, force: true });
}

console.log(`\nRÉSULTAT : ${passed} PASS / ${failed} FAIL`);
if (failed) process.exitCode = 1;

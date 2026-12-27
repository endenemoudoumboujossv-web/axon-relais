import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from './server.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aintdoc-'));
process.env.WHATSAPP_VERIFY_TOKEN = 'verif-test-123';
const server = createAppServer({ rootDir: path.dirname(new URL(import.meta.url).pathname), dataDir: dir });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;
let pass = 0, fail = 0;
async function check(name, fn) { try { await fn(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '-', e.message); } }

try {
  await check('health initial', async () => { const r = await fetch(base + '/api/aintdoc/health'); assert.equal(r.status, 200); const j = await r.json(); assert.equal(j.status, 'ok'); assert.equal(j.entries, 0); });
  await check('créer une fiche', async () => { const r = await fetch(base + '/api/aintdoc/entries', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({ type:'promesse', party:'Atelier Kossi', amount:150000, currency:'XAF', due:'2027-01-10', proof:'photo facture', missing:'reçu', note:'test' }) }); assert.equal(r.status, 201); const j = await r.json(); assert.equal(j.entry.party, 'Atelier Kossi'); assert.ok(j.entry.id); });
  await check('refuser sans partie', async () => { const r = await fetch(base + '/api/aintdoc/entries', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({ type:'commande' }) }); assert.equal(r.status, 400); });
  await check('lire les fiches', async () => { const r = await fetch(base + '/api/aintdoc/entries'); assert.equal(r.status, 200); const j = await r.json(); assert.equal(j.count, 1); assert.equal(j.entries[0].party, 'Atelier Kossi'); });
  await check('vérification webhook WhatsApp', async () => { const r = await fetch(base + '/api/aintdoc/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verif-test-123&hub.challenge=12345'); assert.equal(r.status, 200); assert.equal(await r.text(), '12345'); });
  await check('refus mauvais jeton webhook', async () => { const r = await fetch(base + '/api/aintdoc/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=mauvais&hub.challenge=12345'); assert.equal(r.status, 403); });
  await check('recevoir un message WhatsApp', async () => { const payload = { entry:[{ changes:[{ value:{ messages:[{ from:'22501020304', id:'wamid.TEST', text:{ body:'Le client promet 50000 FCFA vendredi' } }] } }] }] }; const r = await fetch(base + '/api/aintdoc/whatsapp/webhook', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(payload) }); assert.equal(r.status, 200); const j = await r.json(); assert.equal(j.stored, true); });
  await check('message stocké dans le registre', async () => { const r = await fetch(base + '/api/aintdoc/entries'); const j = await r.json(); assert.equal(j.count, 2); assert.equal(j.entries[0].type, 'message'); assert.equal(j.entries[0].source, 'whatsapp-webhook'); assert.match(j.entries[0].note, /50000 FCFA/); });
} finally {
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`RESULT ${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);

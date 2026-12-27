import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { createAgentRuntime } from './agents-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VERSION = '0.1.0';
const MAX_BODY_BYTES = 200_000;
const ALLOWED_PROVIDERS = new Set(['twin','gemini','chatgpt','claude','perplexity','grok']);
const ALLOWED_CHANNELS = new Set(['import-manuel','whatsapp-business','facebook-instagram','tiktok','vk','zoom']);
const MIME = {
  '.html':'text/html; charset=utf-8',
  '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8',
  '.json':'application/json; charset=utf-8',
  '.md':'text/markdown; charset=utf-8',
  '.png':'image/png',
  '.svg':'image/svg+xml'
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function sendText(res, status, body, contentType = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': contentType, 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('body_too_large'), { code: 'BODY_TOO_LARGE' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  if (!raw.trim()) throw Object.assign(new Error('Corps JSON vide.'), { code: 'BAD_JSON' });
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('objet attendu');
    return data;
  } catch {
    throw Object.assign(new Error('Corps JSON invalide.'), { code: 'BAD_JSON' });
  }
}

export function loadConnectors(rootDir = __dirname) {
  return JSON.parse(fs.readFileSync(path.join(rootDir, 'connectors.json'), 'utf8'));
}

export function buildDemoDeliberation(payload, connectors) {
  const question = payload.question.trim();
  const objective = payload.objective || 'décider';
  const short = question.length > 170 ? `${question.slice(0, 167)}…` : question;
  const byId = new Map(connectors.map(item => [item.id, item]));
  const objectiveActions = {
    'décider':'Formuler une décision courte, avec le critère qui permet de la trancher.',
    'vérifier':'Séparer ce qui est prouvé, ce qui est déclaré et ce qui reste inconnu.',
    'produire':'Définir un livrable daté, testable par une personne extérieure.',
    'auditer':'Lister les écarts entre ce qui est annoncé et ce qui est réellement démontré.'
  };
  return {
    mode: 'demo',
    demo: true,
    notice: 'Démonstration locale : aucune IA externe n’a été interrogée. Aucune réponse de fournisseur n’est simulée.',
    generatedAt: new Date().toISOString(),
    objective,
    synthesis: {
      decision: `Traiter « ${short} » comme une décision à preuves : ${objectiveActions[objective] || objectiveActions['décider']}`,
      risks: [
        'Confondre une réponse d’IA avec une preuve opérationnelle.',
        'Annoncer une connexion, une conformité ou un revenu avant un test réel.',
        'Multiplier les projets sans responsable ni date de livraison.'
      ],
      nextStep: 'Choisir une action mesurable, la tester devant le demandeur, puis consigner la preuve et la limite restante.'
    },
    providers: payload.providers.map(id => {
      const found = byId.get(id);
      const status = found?.status || 'not_configured';
      const statusLabel = status === 'active' ? 'Coordination Twin active' : status === 'local' ? 'Non interrogé — serveur local requis' : status === 'unavailable' ? 'Non interrogé — intégration indisponible' : 'Non interrogé — autorisation ou clé requise';
      return { id, name: found?.name || id, status, statusLabel };
    })
  };
}

export function createAppServer(options = {}) {
  const rootDir = options.rootDir || __dirname;
  const dataDir = options.dataDir || process.env.AXON_DATA_DIR || path.join(rootDir, 'data');
  const agentRuntime = options.agentRuntime || createAgentRuntime({ rootDir, dataDir });
  const messagesFile = path.join(dataDir, 'messages.ndjson');
  const aintdocFile = path.join(dataDir, 'aintdoc-entries.ndjson');
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(messagesFile)) fs.writeFileSync(messagesFile, '', 'utf8');
  if (!fs.existsSync(aintdocFile)) fs.writeFileSync(aintdocFile, '', 'utf8');

  function readAintDocEntries() {
    if (!fs.existsSync(aintdocFile)) return [];
    return fs.readFileSync(aintdocFile, 'utf8').split('\n').filter(Boolean).map(line => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean);
  }

  function appendAintDocEntry(entry) {
    fs.appendFileSync(aintdocFile, `${JSON.stringify(entry)}\n`, 'utf8');
  }

  function cleanText(value, max) {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
  }

  function readMessages() {
    if (!fs.existsSync(messagesFile)) return [];
    return fs.readFileSync(messagesFile, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map(line => { try { return JSON.parse(line); } catch { return null; } })
      .filter(Boolean);
  }

  function appendMessage(message) {
    fs.appendFileSync(messagesFile, `${JSON.stringify(message)}\n`, 'utf8');
  }

  async function handleApi(req, res, pathname) {
    const method = req.method || 'GET';
    if (pathname === '/api/health' && method === 'GET') {
      const connectors = loadConnectors(rootDir);
      return sendJson(res, 200, {
        name: 'AXON RELAIS',
        version: VERSION,
        status: 'ok',
        mode: 'demo',
        externalCallsEnabled: false,
        providers: connectors.length,
        storage: 'local-ndjson',
        generatedAt: new Date().toISOString()
      });
    }

    if (pathname === '/api/connectors' && method === 'GET') {
      return sendJson(res, 200, loadConnectors(rootDir));
    }

    if (pathname === '/api/deliberate' && method === 'POST') {
      let body;
      try { body = await readJson(req); }
      catch (error) {
        if (error.code === 'BODY_TOO_LARGE') return sendJson(res, 413, { error: 'Demande trop volumineuse (200 Ko maximum).' });
        return sendJson(res, 400, { error: 'Corps JSON invalide ou vide.' });
      }
      if (typeof body.question !== 'string' || body.question.trim().length < 8) {
        return sendJson(res, 400, { error: 'La question doit contenir au moins 8 caractères.' });
      }
      if (body.question.trim().length > 3000) {
        return sendJson(res, 400, { error: 'La question ne doit pas dépasser 3 000 caractères.' });
      }
      if (!Array.isArray(body.providers) || body.providers.length === 0) {
        return sendJson(res, 400, { error: 'Sélectionnez au moins un participant.' });
      }
      const providers = [...new Set(body.providers)];
      if (providers.length > 8 || providers.some(id => typeof id !== 'string' || !ALLOWED_PROVIDERS.has(id))) {
        return sendJson(res, 400, { error: 'Participant inconnu ou liste trop longue.' });
      }
      const objective = typeof body.objective === 'string' && body.objective.trim() ? body.objective.trim().slice(0, 80) : 'décider';
      return sendJson(res, 200, buildDemoDeliberation({ question: body.question.trim(), providers, objective }, loadConnectors(rootDir)));
    }

    if (pathname === '/api/messages' && method === 'GET') {
      const messages = readMessages().reverse();
      return sendJson(res, 200, { messages, count: messages.length, storage: 'local-ndjson' });
    }

    if (pathname === '/api/messages' && method === 'POST') {
      let body;
      try { body = await readJson(req); }
      catch (error) {
        if (error.code === 'BODY_TOO_LARGE') return sendJson(res, 413, { error: 'Message trop volumineux (200 Ko maximum).' });
        return sendJson(res, 400, { error: 'Corps JSON invalide ou vide.' });
      }
      if (typeof body.channel !== 'string' || !ALLOWED_CHANNELS.has(body.channel)) {
        return sendJson(res, 400, { error: 'Canal inconnu. Utilisez import-manuel, whatsapp-business, facebook-instagram, tiktok, vk ou zoom.' });
      }
      if (typeof body.author !== 'string' || body.author.trim().length < 1 || body.author.trim().length > 80) {
        return sendJson(res, 400, { error: 'Le nom du contact doit contenir entre 1 et 80 caractères.' });
      }
      if (typeof body.body !== 'string' || body.body.trim().length < 1 || body.body.trim().length > 2000) {
        return sendJson(res, 400, { error: 'Le message doit contenir entre 1 et 2 000 caractères.' });
      }
      const message = {
        id: randomUUID(),
        channel: body.channel,
        author: body.author.trim(),
        body: body.body.trim(),
        createdAt: new Date().toISOString(),
        status: 'demo'
      };
      appendMessage(message);
      return sendJson(res, 201, { message });
    }

    if (pathname === '/api/aintdoc/health' && method === 'GET') {
      return sendJson(res, 200, { name: 'AintDoc', version: '0.1.0', status: 'ok', storage: 'local-ndjson', entries: readAintDocEntries().length, whatsappWebhook: Boolean(process.env.WHATSAPP_VERIFY_TOKEN), generatedAt: new Date().toISOString() });
    }

    if (pathname === '/api/aintdoc/entries' && method === 'GET') {
      const entries = readAintDocEntries().reverse();
      return sendJson(res, 200, { entries, count: entries.length, storage: 'local-ndjson' });
    }

    if (pathname === '/api/aintdoc/entries' && method === 'POST') {
      let body;
      try { body = await readJson(req); }
      catch (error) {
        if (error.code === 'BODY_TOO_LARGE') return sendJson(res, 413, { error: 'Fiche trop volumineuse (200 Ko maximum).' });
        return sendJson(res, 400, { error: 'Corps JSON invalide ou vide.' });
      }
      const party = cleanText(body.party, 120);
      if (!party) return sendJson(res, 400, { error: 'Le champ party est obligatoire.' });
      const allowedTypes = new Set(['commande','promesse','facture','document','message']);
      const type = allowedTypes.has(body.type) ? body.type : 'commande';
      const amount = body.amount === undefined || body.amount === '' ? null : Number(body.amount);
      if (amount !== null && (!Number.isFinite(amount) || amount < 0)) return sendJson(res, 400, { error: 'Montant invalide.' });
      const entry = {
        id: randomUUID(), type, party, amount,
        currency: cleanText(body.currency, 8) || 'XAF',
        due: cleanText(body.due, 10), proof: cleanText(body.proof, 180),
        missing: cleanText(body.missing, 180), note: cleanText(body.note, 1000),
        source: cleanText(body.source, 30) || 'api',
        createdAt: new Date().toISOString()
      };
      appendAintDocEntry(entry);
      return sendJson(res, 201, { entry });
    }

    if (pathname === '/api/aintdoc/whatsapp/webhook' && method === 'GET') {
      const url = new URL(req.url || '/', 'http://localhost');
      const mode = url.searchParams.get('hub.mode') || url.searchParams.get('hub.mode');
      const token = url.searchParams.get('hub.verify_token') || url.searchParams.get('hub.verify_token');
      const challenge = url.searchParams.get('hub.challenge') || url.searchParams.get('hub.challenge');
      if (mode === 'subscribe' && token && process.env.WHATSAPP_VERIFY_TOKEN && token === process.env.WHATSAPP_VERIFY_TOKEN) return sendText(res, 200, challenge || '');
      return sendJson(res, 403, { error: 'Vérification WhatsApp refusée.' });
    }

    if (pathname === '/api/aintdoc/whatsapp/webhook' && method === 'POST') {
      let body;
      try { body = await readJson(req); }
      catch (error) {
        if (error.code === 'BODY_TOO_LARGE') return sendJson(res, 413, { error: 'Webhook trop volumineux (200 Ko maximum).' });
        return sendJson(res, 400, { error: 'Corps JSON invalide ou vide.' });
      }
      const change = body.entry?.[0]?.changes?.[0]?.value;
      const message = change?.messages?.[0];
      if (!message) return sendJson(res, 200, { received: true, stored: false, reason: 'no_message' });
      const text = message.text?.body || message.button?.text || message.interactive?.list_reply?.title || '';
      const entry = {
        id: randomUUID(), type: 'message', party: cleanText(message.from || 'WhatsApp inconnu', 120),
        amount: null, currency: '', due: '', proof: cleanText(message.id, 180), missing: '',
        note: cleanText(text, 1000), source: 'whatsapp-webhook', createdAt: new Date().toISOString()
      };
      appendAintDocEntry(entry);
      return sendJson(res, 200, { received: true, stored: true, entryId: entry.id });
    }

    const agentResult = await agentRuntime.handleRequest(method, pathname, () => readJson(req));
    if (agentResult) return sendJson(res, agentResult.status, agentResult.payload);

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'Route API inconnue.' });
    }
    return false;
  }

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      let pathname;
      try { pathname = decodeURIComponent(url.pathname); }
      catch { return sendText(res, 400, 'URL invalide.'); }

      if (pathname.startsWith('/api/')) {
        const handled = await handleApi(req, res, pathname);
        if (handled === false) sendJson(res, 404, { error: 'Route API inconnue.' });
        return;
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD');
        return sendText(res, 405, 'Méthode non autorisée.');
      }
      if (pathname.startsWith('/data/') || pathname.includes('/.')) return sendText(res, 404, 'Introuvable.');
      if (pathname === '/') pathname = '/index.html';
      const filePath = path.resolve(rootDir, `.${pathname}`);
      if (!filePath.startsWith(`${path.resolve(rootDir)}${path.sep}`)) return sendText(res, 403, 'Accès refusé.');
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return sendText(res, 404, 'Introuvable.');
      const ext = path.extname(filePath).toLowerCase();
      const body = fs.readFileSync(filePath);
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': body.length,
        'Cache-Control': 'no-cache'
      });
      if (req.method === 'HEAD') res.end(); else res.end(body);
    } catch (error) {
      console.error(error);
      if (!res.headersSent) sendJson(res, 500, { error: 'Erreur interne du serveur.' });
      else res.end();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const runtime = createAgentRuntime({ rootDir: __dirname });
  if (process.argv.includes('--once')) {
    const result = runtime.runTick();
    console.log(JSON.stringify(result, null, 2));
  } else {
    const port = Number(process.env.PORT || 8788);
    const host = process.env.HOST || '127.0.0.1';
    const useLoop = process.argv.includes('--loop');
    if (useLoop) {
      const interval = Number(process.env.AXON_INTERVAL_MS || 900000);
      runtime.startLoop(interval);
      console.log('Boucle de suivi active: controle toutes les ' + Math.round(Math.max(30000, interval) / 60000) + ' minutes. Aucun appel IA automatique.');
    }
    const server = createAppServer({ agentRuntime: runtime });
    server.listen(port, host, () => {
      console.log('AXON RELAIS ' + VERSION + ' - http://' + host + ':' + port);
      console.log('Mode local-first: aucune IA externe interrogee sans cle serveur et sans action explicite.');
    });
    const shutdown = () => {
      runtime.stopLoop();
      server.close(() => process.exit(0));
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  }
}

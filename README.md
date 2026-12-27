# AXON RELAIS — prototype professionnel

Poste de pilotage en trois pages pour préparer une délibération entre plusieurs IA et organiser des conversations clients sans afficher de fausses connexions.

## Pages

- `index.html` — Délibérer : question, participants souhaités, synthèse de démonstration.
- `messages.html` — Messages : boîte locale, ajout de messages de test, canaux à autoriser.
- `connexions.html` — Connexions : registre réel des services et de leur statut.

## Lancer localement

```bash
node server.mjs
# http://127.0.0.1:8788
```

Le serveur n'utilise aucune dépendance externe. Les messages de test sont stockés dans `data/messages.ndjson`.

## Tester le backend

```bash
node test-backend.mjs
```

## État actuel et limites

- Le frontend fonctionne aussi seul sur GitHub Pages ; dans ce cas, la délibération est une démonstration locale déterministe.
- Le backend local est testé mais n'est pas hébergé sur Internet dans cette version.
- Aucune IA externe ni API sociale n'est appelée automatiquement : chaque service doit être autorisé officiellement (clé API côté serveur ou OAuth) avant activation.
- Les réponses de fournisseurs ne sont pas simulées : la synthèse est explicitement marquée « démonstration ».
- Aucun secret ne doit être placé dans le navigateur ou dans le dépôt.

## Services cartographiés

Twin, Gemini, ChatGPT, Claude, Perplexity, Grok, Muse, Pinokio, Ollama, WhatsApp Business, WhatsApp personnel, Facebook, Instagram, Snapchat, TikTok, VKontakte, Zoom, LinkedIn et X. Les statuts sont dans `connectors.json`.

Aucune promesse de revenu, de partenariat, de certification ou de conformité n'est formulée par ce prototype.

## Mise à jour 27/12/2026 - AXON NICHE + AXON AGENTS

Nouvelles pages :

- `niche.html` - catalogue de 13 opportunites de travail en ligne accessibles depuis la France (sondages, micro-taches, etudes, emploi, IA), avec paiement, seuil, delai, limite et source datee du 27/12/2026.
- `agents.html` - registre de 7 roles agentiques et 10 fournisseurs avec statut reel : actif via Twin ou moteur local, cle requise, non lie ou indisponible.
- `opportunities.json` - donnees du catalogue, disclaimer inclus; aucune garantie de gain.
- `agents.json` - roles, fournisseurs, variables serveur attendues et limites.

### Ce qui fonctionne vraiment

- Creation de missions dans le navigateur (localStorage) ou cote serveur (data/state.json).
- Transitions de statut controlees : `a_verifier` -> `en_cours` -> `fait` (preuve obligatoire) ou `bloque` (motif obligatoire).
- Refus d'une mission terminee sans preuve, refus des transitions interdites.
- Tick de suivi : controle les missions arrivees a echeance et horodate le passage. Aucun appel IA, aucun envoi de message.
- Adaptateur Gemini optionnel : `POST /api/ai/plan` appelle reellement l'API Google seulement si `GEMINI_API_KEY` est definie cote serveur. Sans cle : erreur 503 explicite, aucun appel ni simulation.

### Ce qui n'est pas actif ici

- GitHub Pages sert seulement le front statique : pas de backend, pas de boucle, pas de 24/7.
- Le service permanent exige un hebergeur ou une machine toujours allumee : `node server.mjs --loop`.
- Les fournisseurs ChatGPT, Claude, Perplexity, Grok, Muse, Pinokio et Ollama sont cartographies mais ne sont pas appeles par ce backend.
- Aucune cle API n'est stockee dans le navigateur ou dans le depot.

### Commandes

```bash
node server.mjs          # site + API locales, sans boucle
node server.mjs --loop   # ajoute le tick planifie (15 min par defaut)
node server.mjs --once   # execute un tick puis quitte
node test-backend.mjs    # 33 tests existants
node test-agents.mjs     # 20 tests du systeme agentique
```

## AXON GNOSE NEXUS CORP BY SETPROM (27/12/2026)

Page `gnose.html` : academies internes, 8 cours gratuits a badge, 5 certifications officielles externes payantes, aides et organismes, portails toutes disciplines, portefeuille de 13 projets et etat reel des moteurs IA. Aucun diplome ni certification professionnelle n'est delivre par AXON GNOSE NEXUS. Donnees dans `gnose.json`.

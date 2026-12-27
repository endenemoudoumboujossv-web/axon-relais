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

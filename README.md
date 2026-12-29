# Trackili My Goals

App dyal goals 2027: kola goal (résultat) w t7t mennou les actions dyalo, update kola nhar l7ed, notification kola sba7. L'app b 3 loghat: English (default), Français, Darija.

## Jerreb f PC

`npx serve public`, w 7ell l'lien li kayban. Sauvegarde online w notifications kaykhdmou ghir f Netlify.

## GitHub

1. Dkhel l https://github.com/new, smiya `trackili-my-goals`, khtar **Private**, Create.
2. Clic 3la **uploading an existing file**.
3. Jerr l contenu dyal had dossier (`public`, `netlify`, `netlify.toml`, `package.json`, `README.md`), mn b3d **Commit changes**.

`netlify.toml` w `package.json` khasshom ykounou f l bdaya dyal repo, machi west chi dossier.

## Netlify

1. **Add new site** > **Import an existing project** > GitHub > `trackili-my-goals`.
2. Ma tbeddel walo f les réglages, clic **Deploy**.

Ma kayn 7ta clé wla mot de passe li tzid: les clés dyal notifications kaytsawbou bo7dhom. Drag & drop dyal dossier f Netlify ma kayinstallich les fonctions, donc dima doz mn GitHub.

## Android

1. 7ell l'lien dyal Netlify f Chrome.
2. Menu ⋮ > **Installer l'application**.
3. 7ell l'app > **Settings** > **Turn on notifications** > **Test it now**.

## Fichiers

| Fichier | Dyalach |
|---|---|
| `public/core.js` | L 7sab dyal goals w messages dyal notifications |
| `public/app.js` | Les pages |
| `public/i18n.js` | Ga3 les textes, b 3 loghat |
| `public/icons.js` | Icons dyal goals |
| `public/vendor/` | Three.js (l'moteur dyal 3D) |
| `public/scene.js` | Logo 3D |
| `public/charts.js` | Charts |
| `netlify/functions/sync.mjs` | Sauvegarde online |
| `netlify/functions/push.mjs` | Abonnement notifications |
| `netlify/functions/reminders.mjs` | Kaydour kola sa3a w kaysifet notifications |

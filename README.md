# Trackili My Goals

App dyal goals 2027: kola goal (résultat) w t7t mennou les actions dyalo, update kola nhar l7ed, notification kola sba7. L'app b 3 loghat: English (default), Français, Darija.

## Compte

Login nichan: username `admin`, w l'mot de passe li f Netlify: **Project configuration > Environment variables > `ADMIN_PASSWORD`** (`ADMIN_NAME` hiya smiya li kaybanou biha notifications). L'mot de passe **ma kaytktebch f l'code**, 7it l'repo public. Ila beddelti chi variable, dir **Trigger deploy**.

T9der tbeddel l'mot de passe mn **Settings > My account**. Nsitih mn b3d? F Netlify: **Blobs** > `trackili` > mse7 `user/admin`, w `ADMIN_PASSWORD` kayrje3 ykhdem. Dkhel l'awel mn appareil li fih goals dyalek.

## Jerreb f PC

```
npm install
npm run dev
```

W 7ell http://localhost:5177. L'compte dyal tajriba (`admin` / `admin`) kaytmse7 mlli t7bess l'serveur.

## GitHub Actions

Kola push, `.github/workflows/ci.yml` kay-testi l'app bo7do. Netlify hiya li kat-publier: mlli tkoun mrbouta m3a l'repo, kola push l `main` kaytla3 l'site.

## Netlify

1. https://app.netlify.com/start > GitHub > `trackili-goals`.
2. Ma tbeddel walo, clic **Deploy**. Les clés dyal notifications kaytsawbou bo7dhom.
3. Zid `ADMIN_PASSWORD` f Environment variables, dir **Trigger deploy**, w dkhel.

## Téléphone

- **Android:** Chrome > ⋮ > **Install app**. **iPhone:** Safari > Share > **Add to Home Screen**.
- 7ell l'app > **Settings** > **Turn on notifications** > **Test it now**.

## Fichiers

| Fichier | Dyalach |
|---|---|
| `public/core.js` | L 7sab dyal goals w messages dyal notifications |
| `public/game.js` | Points, levels, badges, streaks, forecast |
| `public/app.js` | Les pages |
| `public/i18n.js` | Ga3 les textes, b 3 loghat |
| `public/icons.js` | Icons dyal goals |
| `public/vendor/` | Three.js (l'moteur dyal 3D) |
| `public/scene.js` | Logo 3D |
| `public/charts.js` | Charts |
| `netlify/functions/login.mjs` | Compte w mot de passe |
| `netlify/functions/sync.mjs` | Sauvegarde online |
| `netlify/functions/push.mjs` | Abonnement notifications |
| `netlify/functions/reminders.mjs` | Kaydour kola sa3a w kaysifet notifications |
| `test/` | Les tests |

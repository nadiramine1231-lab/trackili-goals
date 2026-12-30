# Trackili MyGoals

App dyal goals 2027: kola goal (résultat) w t7t mennou les actions dyalo, update kola nhar l7ed, notification kola sba7. L'app b 3 loghat: English (default), Français, Darija.

## Compte

Ay wa7ed y9der ydir compte dyalo mn **Register** (smiya, username, mot de passe), w kola wa7ed kaychouf ghir goals dyalo. `admin` howa compte dyal moul l'app:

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

- **Android:** telecharge [trackili.apk](https://github.com/nadiramine1231-lab/trackili-goals/releases/latest/download/trackili.apk) w 7ello.
- **iPhone:** Safari > Share > **Add to Home Screen**.
- F l'app: **Settings** > **Turn on notifications** > **Test it now**.

L'app Android (`android/`) fiha les fichiers dyal `public/` dakhel l'APK, w katkhdem bla navigateur: ghir `/api/` li kaymchi l internet, w notifications kaydirhom téléphone. Mlli l'site kaytbeddel, l'app katnezzel les fichiers jdad bo7dha (`/bundle.json`, SHA-256) w kaykhdmou f l'ouverture jaya. APK jdid khassou ghir ila tbeddel code Java: zid `versionCode` w `versionName` f `android/app/build.gradle`. Bla secrets `ANDROID_KEYSTORE` (base64) w `ANDROID_KEYSTORE_PASSWORD`, kola version katkhrej b clé jdida w khass t7eyyed l'app l9dima lwel.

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
| `netlify/functions/reminders.mjs` | Kola 5 d9aye9: messages w reminders f wa9t kola action |
| `test/` | Les tests |

# m4nu g4rou — Veillée des Loups

Compagnon du meneur de jeu pour le Loup-Garou : écran d'ambiance sur la télé, joueurs qui rejoignent par QR code sans inscription, rôles distribués en secret sur les téléphones et déroulé guidé pas à pas pour le meneur.

Production : https://g4rou.m4nu.fr (déployé par GitHub Actions à chaque push sur `main`).

## Arborescence

| Chemin | Contenu |
| --- | --- |
| `site/` | Le site statique (`index.html`, `app.js`, `roles.js`, `audio.js`, `style.css`, `lib/`) |
| `site/voix/` | Voix du conteur générées avec ElevenLabs : `<clé>-<n>.mp3` (clés du script des voix), lues par l'écran TV |
| `Dockerfile` | Image Nginx non root qui sert `site/` et relaie `/mqtt` vers Mosquitto |
| `deploy/` | `compose.yaml` (g4rou + g4rou-mqtt), `deploy.sh` serveur, conf Nginx, Mosquitto, Caddy ; voir `deploy/README.md` |
| `.github/workflows/deploy.yml` | Vérif JS → image GHCR → déploiement SSH sur serveur.m4nu |
| `dev/` | Broker MQTT local pour tester sans serveur |
| `prototypes/` | Premières versions : écran + télécommande (artifact Claude) et personnages 3D Three.js |

## Fonctionnement

- Trois vues dans une seule page, choisies par le lien : écran (`r=tv`), meneur (`r=gm`), joueur (`r=p`).
- Synchro MQTT sur WebSocket : `wss://g4rou.m4nu.fr/mqtt` en priorité, sinon brokers publics (HiveMQ, EMQX).
- Messages chiffrés AES-GCM, clé uniquement dans le fragment `#` du lien de partie.
- Le téléphone du meneur fait autorité : il garde l'état (localStorage) et publie l'état public (retained) et le rôle privé de chaque joueur.
- 25 rôles dans `site/roles.js` ; le déroulé (étapes, textes à lire, règles) est dans `STEPS` de `site/app.js`.

## Tester en local

```bash
cd dev && npm i aedes@0.51 websocket-stream && node broker.js
cd site && python3 -m http.server 8080
# http://localhost:8080/?broker=ws://localhost:8888
```

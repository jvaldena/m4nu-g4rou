# Déploiement sur serveur.m4nu

| Rôle | URL | Où |
|---|---|---|
| Site (Nginx + fichiers statiques) | https://g4rou.m4nu.fr | conteneur `g4rou`, `/opt/g4rou` |
| Synchro temps réel (Mosquitto, WebSocket) | https://g4rou.m4nu.fr/mqtt | conteneur `g4rou-mqtt`, réseau interne `g4rou` |

Le navigateur se connecte à `wss://g4rou.m4nu.fr/mqtt`. Si ce chemin ne répond pas, le site bascule
sur des serveurs MQTT publics (HiveMQ, EMQX) ; les messages restent chiffrés de bout en bout.

## Mise en place (une seule fois)

### DNS (zone m4nu.fr chez OVH)

- `g4rou` : A `57.131.141.70` + AAAA `2001:41d0:701:1100::ec27`

### Fichiers sur le serveur

```bash
ssh m4nu 'mkdir -p /opt/g4rou'
scp deploy/compose.yaml deploy/deploy.sh deploy/mosquitto.conf deploy/veillee.acl m4nu:/opt/g4rou/
ssh m4nu 'chmod +x /opt/g4rou/deploy.sh'
```

À recopier s'ils changent (comme pour m4nu-d4rts).

### Proxy

```bash
scp deploy/g4rou.m4nu.fr.caddy m4nu:/data/coolify/proxy/caddy/dynamic/
ssh m4nu 'docker exec coolify-proxy caddy reload --config /config/caddy/Caddyfile.autosave --adapter caddyfile --address 127.0.0.1:2019'
```

Comme pour d4rts : ne pas recharger avec `/dynamic/Caddyfile`.

### Clé SSH de déploiement

Une clé dédiée, restreinte au script de ce projet :

```bash
ssh-keygen -t ed25519 -N '' -C 'github-actions-g4rou' -f /tmp/g4rou_deploy
# Sur le serveur, ajouter à ~/.ssh/authorized_keys de jerome :
# command="/opt/g4rou/deploy.sh",restrict ssh-ed25519 AAAA... github-actions-g4rou
```

### Secrets de l'environnement GitHub `serveur.m4nu` (dépôt m4nu-g4rou)

| Secret | Valeur |
|---|---|
| `DEPLOY_SSH_KEY` | contenu de `/tmp/g4rou_deploy` (clé privée) |
| `DEPLOY_KNOWN_HOSTS` | `ssh-keyscan -t ed25519 57.131.141.70` |

Puis supprimer `/tmp/g4rou_deploy*`.

## Déploiement automatique (GitHub Actions)

Chaque push sur `main` (ou « Run workflow ») lance `.github/workflows/deploy.yml` : vérification
de la syntaxe JS, build de `ghcr.io/jvaldena/g4rou:<sha>`, mise à jour des conteneurs, puis
vérification que https://g4rou.m4nu.fr répond.

Revenir à une version précédente : relancer un ancien run du workflow.

## Vérifier la synchro

Ouvre https://g4rou.m4nu.fr, « Créer une partie sur cet écran » : en bas à droite, « Synchro active »
avec un point vert. Pour voir quel serveur est utilisé : le paramètre `b=0` dans le lien de partie
correspond à `/mqtt` du site (b=1 et b=2 sont les serveurs publics de secours).

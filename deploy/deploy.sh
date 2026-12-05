#!/bin/sh
# Installé sur le serveur dans /opt/g4rou/deploy.sh, à côté de compose.yaml.
# Appelé uniquement via la clé SSH de déploiement de GitHub Actions, restreinte dans
# ~/.ssh/authorized_keys par command="/opt/g4rou/deploy.sh" : la commande demandée
# par le client arrive dans SSH_ORIGINAL_COMMAND (« <utilisateur GHCR> <sha du commit> »)
# et le jeton GHCR sur stdin.
set -eu

cd "$(dirname "$0")"

# shellcheck disable=SC2086 # découpage voulu des deux arguments (sans expansion des *)
set -f
set -- ${SSH_ORIGINAL_COMMAND:-}
if [ "$#" -ne 2 ]; then
  echo "usage : <utilisateur GHCR> <sha du commit>" >&2
  exit 2
fi
user=$1
tag=$2
echo "$user" | grep -Eq '^[A-Za-z0-9-]{1,39}$' || { echo "utilisateur invalide" >&2; exit 2; }
echo "$tag" | grep -Eq '^[0-9a-f]{40}$' || { echo "tag invalide" >&2; exit 2; }

# Config Docker temporaire : le jeton GHCR ne reste pas sur le serveur
DOCKER_CONFIG=$(mktemp -d)
export DOCKER_CONFIG
trap 'rm -rf "$DOCKER_CONFIG"' EXIT
docker login ghcr.io -u "$user" --password-stdin >/dev/null

export TAG="$tag"
docker compose pull --quiet
docker compose up -d --no-build --remove-orphans

# Attendre le HEALTHCHECK du Dockerfile
i=0
until [ "$(docker inspect -f '{{.State.Health.Status}}' g4rou)" = healthy ]; do
  i=$((i + 1))
  if [ "$i" -gt 30 ]; then
    echo "g4rou n'est pas healthy après 90 s" >&2
    docker logs --tail 50 g4rou >&2
    exit 1
  fi
  sleep 3
done

docker image prune -f >/dev/null
echo "g4rou déployé : $tag"

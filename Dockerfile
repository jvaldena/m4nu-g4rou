# Image de production de m4nu-g4rou : site statique servi par Nginx (non root).
# /mqtt est relayé vers le conteneur Mosquitto g4rou-mqtt (voir deploy/compose.yaml).
FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY site/ /usr/share/nginx/html/
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s \
  CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1

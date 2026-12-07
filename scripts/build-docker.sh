#!/usr/bin/env bash
# Gera o instalador e o .exe portátil do Windows dentro do Docker (imagem electronuserland/builder:wine),
# sem rodar o electron-builder no Windows (lá ele costuma dar EPERM ao criar subprocesso em máquina da empresa).
#
# Uso, no WSL, de dentro da pasta do projeto (pode ser em /mnt/c/...):
#   ./scripts/build-docker.sh                  os dois (npm run dist)
#   ./scripts/build-docker.sh dist:instalador  só o instalador
#   ./scripts/build-docker.sh dist:portatil    só o portátil
# Ou no Windows (cmd/PowerShell), na pasta do projeto: scripts\build-docker.cmd [alvo]
# Os .exe saem em dist/, como no build normal.
#
# Proxy da empresa: exporte HTTP_PROXY/HTTPS_PROXY antes, ou crie scripts/build-docker.env (fica fora do
# git) a partir do scripts/build-docker.env.exemplo. Se o proxy troca o certificado HTTPS (erro
# "self-signed certificate in certificate chain"), aponte TASKMON_CA_CERT pro .crt/.pem da empresa.
#
# Outras variáveis (opcionais):
#   TASKMON_BUILDER_IMAGE  imagem do builder (padrão electronuserland/builder:wine)
#   TASKMON_DOCKER         comando do docker (padrão: docker, ou sudo docker se precisar)
#   TASKMON_DOCKER_NETWORK rede do container (padrão: a do Docker; host quando o proxy é 127.0.0.1/localhost)
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$PWD"
TARGET="${1:-dist}"
case "$TARGET" in
  dist | dist:instalador | dist:portatil) ;;
  *) echo "Alvo desconhecido: $TARGET (use dist, dist:instalador ou dist:portatil)" >&2; exit 2 ;;
esac

if [ -f scripts/build-docker.env ]; then
  # shellcheck disable=SC1091
  set -a; . scripts/build-docker.env; set +a
fi

IMAGE="${TASKMON_BUILDER_IMAGE:-electronuserland/builder:wine}"
if [ -n "${TASKMON_DOCKER:-}" ]; then
  read -r -a DOCKER <<< "$TASKMON_DOCKER"
elif docker info > /dev/null 2>&1; then
  DOCKER=(docker)
elif sudo -n true 2> /dev/null || [ -t 0 ]; then
  DOCKER=(sudo docker)
else
  echo "Não consegui falar com o Docker (nem com sudo). O serviço está rodando? (sudo service docker start)" >&2
  exit 1
fi
if ! "${DOCKER[@]}" info > /dev/null 2>&1; then
  echo "O Docker não respondeu. No WSL sem Docker Desktop: sudo service docker start" >&2
  exit 1
fi

# Variáveis que entram no container
ENVS=(
  -e ELECTRON_CACHE=/root/.cache/electron
  -e ELECTRON_BUILDER_CACHE=/root/.cache/electron-builder
  -e ELECTRON_SKIP_BINARY_DOWNLOAD=1 # o npm ci não precisa do Electron de Linux; o do Windows o builder baixa
  -e HOST_UID="$(id -u)" -e HOST_GID="$(id -g)"
)
PROXY="${HTTPS_PROXY:-${https_proxy:-${HTTP_PROXY:-${http_proxy:-}}}}"
NOPROXY="${NO_PROXY:-${no_proxy:-localhost,127.0.0.1}}"
if [ -n "$PROXY" ]; then
  echo "Usando o proxy $PROXY"
  ENVS+=(
    -e HTTP_PROXY="${HTTP_PROXY:-${http_proxy:-$PROXY}}" -e HTTPS_PROXY="$PROXY"
    -e http_proxy="${HTTP_PROXY:-${http_proxy:-$PROXY}}" -e https_proxy="$PROXY"
    -e NO_PROXY="$NOPROXY" -e no_proxy="$NOPROXY"
    -e npm_config_proxy="${HTTP_PROXY:-${http_proxy:-$PROXY}}" -e npm_config_https_proxy="$PROXY"
    -e ELECTRON_GET_USE_PROXY=true -e GLOBAL_AGENT_HTTPS_PROXY="$PROXY" -e GLOBAL_AGENT_NO_PROXY="$NOPROXY"
  )
fi
MOUNTS=(
  -v "$ROOT":/project
  # node_modules num volume: não mistura com o node_modules do Windows (binários de outra plataforma) e é
  # bem mais rápido que escrever em /mnt/c
  -v taskmon-node-modules:/project/node_modules
  -v taskmon-npm-cache:/root/.npm
  -v taskmon-electron-cache:/root/.cache/electron
  -v taskmon-electron-builder-cache:/root/.cache/electron-builder
)
if [ -n "${TASKMON_CA_CERT:-}" ]; then
  [ -f "$TASKMON_CA_CERT" ] || { echo "TASKMON_CA_CERT não existe: $TASKMON_CA_CERT" >&2; exit 1; }
  MOUNTS+=(-v "$(realpath "$TASKMON_CA_CERT")":/certs/empresa.crt:ro)
  ENVS+=(-e NODE_EXTRA_CA_CERTS=/certs/empresa.crt -e npm_config_cafile=/certs/empresa.crt -e SSL_CERT_FILE=/certs/empresa.crt)
fi
# Proxy local (cntlm, px, 127.0.0.1:porta): dentro do container o 127.0.0.1 é o próprio container, então usa
# a rede do host. TASKMON_DOCKER_NETWORK força outra (ex.: bridge).
NET=()
if [ -n "${TASKMON_DOCKER_NETWORK:-}" ]; then
  NET=(--network "$TASKMON_DOCKER_NETWORK")
elif [[ "$PROXY" =~ ://(localhost|127\.[0-9.]+|\[::1\])(:|/|$) ]]; then
  echo "Proxy local: usando --network host"
  NET=(--network host)
fi
TTY=()
[ -t 0 ] && [ -t 1 ] && TTY=(-ti)

echo "Build: npm run $TARGET na imagem $IMAGE"
"${DOCKER[@]}" run --rm "${TTY[@]}" "${NET[@]}" "${ENVS[@]}" "${MOUNTS[@]}" -w /project "$IMAGE" /bin/bash -c '
  set -e
  # os arquivos de dist/ saem com o dono de quem rodou o script (e não root), mesmo se der erro
  trap "chown -R \$HOST_UID:\$HOST_GID /project/dist 2> /dev/null || true" EXIT
  echo "node $(node -v), npm $(npm -v)"
  npm ci --no-audit --no-fund
  npm run '"$TARGET"'
'
echo
echo "Pronto:"
ls -1 dist/*.exe 2> /dev/null || echo "(nenhum .exe em dist/; veja o erro acima)"

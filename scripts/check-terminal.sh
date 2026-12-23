#!/bin/bash
# Prova a instalação pelo Terminal do Mac depois de publicar: recusa um download adulterado e instala a versão publicada.
#   bash scripts/check-terminal.sh <versão>
set -euo pipefail
version=$1
folder=$(cd "$(dirname "$0")" && pwd)
program=/Applications/SentinelQA.app
export SENTINELQA_NO_OPEN=1
case "$version" in *-*) export SENTINELQA_CHANNEL=beta ;; esac
# A versão que acabou de sair pode demorar alguns segundos para aparecer.
for _ in $(seq 12); do
  curl -fsSL -H "Authorization: Bearer $GH_TOKEN" 'https://api.github.com/repos/GCarin1/SentinelQA/releases?per_page=50' | grep -q "\"v$version\"" && break
  sleep 5
done

shasum() { echo 0000; }
export -f shasum
if output=$(bash < "$folder/install.sh" 2>&1); then echo 'Um download adulterado foi aceito.'; exit 1; fi
unset -f shasum
case "$output" in *'SHA256 do download não confere'*) ;; *) echo "Falhou por outro motivo: $output"; exit 1 ;; esac
[ ! -e "$program" ] || { echo 'Um download adulterado foi instalado.'; exit 1; }
echo 'Download adulterado recusado.'

bash < "$folder/install.sh"
node "$folder/check-install.mjs" "$version" "$program/Contents/MacOS/SentinelQA"
echo 'O Terminal instalou a versão publicada.'

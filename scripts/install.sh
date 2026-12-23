#!/bin/bash
# Instala ou atualiza o SentinelQA no Mac, sem administrador.
#   Versão publicada: curl -fsSL https://raw.githubusercontent.com/GCarin1/SentinelQA/main/scripts/install.sh | bash
#   Versão de teste:  curl -fsSL https://raw.githubusercontent.com/GCarin1/SentinelQA/develop/scripts/install.sh | SENTINELQA_CHANNEL=beta bash
set -euo pipefail

# Dentro de uma função, um download cortado no meio não executa nada.
main() {
  local repo='GCarin1/SentinelQA' tag version arch name temp base expected actual target
  fail() { echo "$1" >&2; exit 1; }

  [ "$(uname -s)" = Darwin ] || fail 'Este comando é para o Mac. No Windows, use o install.ps1.'
  [ "$(sw_vers -productVersion | cut -d. -f1)" -ge 13 ] || fail 'O SentinelQA precisa do macOS 13 ou mais recente.'
  # Um Terminal aberto pelo Rosetta diz que o processador é Intel.
  if [ "$(sysctl -n hw.optional.arm64 2>/dev/null || true)" = 1 ]; then arch=arm64; else arch=x64; fi

  if [ "${SENTINELQA_CHANNEL:-stable}" = beta ]; then
    # A ordem da lista do GitHub não é a das versões: beta.9 vem depois de beta.10, e a estável depois dos betas dela.
    tag=$(curl -fsSL ${GH_TOKEN:+-H "Authorization: Bearer $GH_TOKEN"} "https://api.github.com/repos/$repo/releases?per_page=50" |
      sed -nE 's/.*"tag_name": *"v([0-9]+)\.([0-9]+)\.([0-9]+)(-beta\.([0-9]+))?".*/\1 \2 \3 \5/p' |
      awk '{ print $1, $2, $3, ($4 == "" ? 999999 : $4) }' | sort -k1,1n -k2,2n -k3,3n -k4,4n | tail -1 |
      awk '{ print "v" $1 "." $2 "." $3 ($4 == 999999 ? "" : "-beta." $4) }')
  else
    tag=$(curl -fsSLI -o /dev/null -w '%{url_effective}' "https://github.com/$repo/releases/latest")
    tag=${tag##*/}
  fi
  case "$tag" in v[0-9]*) ;; *) fail 'Não foi possível descobrir a versão mais nova. Tente de novo mais tarde.' ;; esac
  version=${tag#v}
  name="SentinelQA-$version-mac-$arch.zip"
  base="https://github.com/$repo/releases/download/$tag"

  # A ponte com a IDE é o mesmo programa, com o caminho de um arquivo depois do nome, e pode continuar aberta.
  if ps -axo args= | grep -E '/SentinelQA\.app/Contents/MacOS/SentinelQA( -.*)?$' >/dev/null; then fail 'O SentinelQA está aberto. Encerre o aplicativo e repita o comando.'; fi
  target=/Applications
  if [ ! -w "$target" ] || { [ -e "$target/SentinelQA.app" ] && [ ! -w "$target/SentinelQA.app" ]; }; then
    target="$HOME/Applications"
    mkdir -p "$target"
  fi

  temp=$(mktemp -d)
  trap "rm -rf '$temp'" EXIT
  echo "Baixando o SentinelQA $version"
  curl -fsSL -o "$temp/SHA256SUMS.txt" "$base/SHA256SUMS.txt"
  expected=$(awk -v name="$name" '$2 == name { print $1 }' "$temp/SHA256SUMS.txt")
  [ -n "$expected" ] || fail "A versão $version não tem instalador para o Mac. Para a versão de teste, use SENTINELQA_CHANNEL=beta."
  curl -fL --progress-bar -o "$temp/$name" "$base/$name"
  actual=$(shasum -a 256 "$temp/$name" | cut -d' ' -f1)
  [ "$actual" = "$expected" ] || fail 'O SHA256 do download não confere. A instalação foi interrompida.'
  echo 'SHA256 conferido'

  ditto -x -k "$temp/$name" "$temp/novo"
  codesign --verify --deep --strict "$temp/novo/SentinelQA.app" || fail 'O aplicativo baixado está incompleto. A instalação foi interrompida.'
  # A cópia demorada acontece ao lado: sem espaço em disco ou com Ctrl+C, a versão instalada continua inteira.
  local next="$target/.SentinelQA.novo" old="$target/.SentinelQA.anterior"
  trap "rm -rf '$temp' '$next'" EXIT
  rm -rf "$next" "$old"
  ditto "$temp/novo/SentinelQA.app" "$next"
  if [ -e "$target/SentinelQA.app" ]; then mv "$target/SentinelQA.app" "$old"; fi
  if ! mv "$next" "$target/SentinelQA.app"; then
    if [ -e "$old" ]; then mv "$old" "$target/SentinelQA.app"; fi
    fail 'Não foi possível trocar o aplicativo. A versão anterior foi mantida.'
  fi
  rm -rf "$old"
  echo "SentinelQA $version instalado em $target."
  if [ -z "${SENTINELQA_NO_OPEN:-}" ]; then open "$target/SentinelQA.app"; fi
}
main

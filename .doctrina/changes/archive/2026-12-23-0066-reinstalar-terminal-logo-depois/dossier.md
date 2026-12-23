# Dossier — 0066-reinstalar-terminal-logo-depois

**Reinstalar pelo terminal logo depois de desinstalar** · lane product

**Why.** Reinstalar pelo terminal logo depois de desinstalar deixa o SentinelQA sem arquivos e ele não abre: o instalador precisa esperar a desinstalação e conferir os arquivos, e a falta do componente do Android não pode impedir a abertura

## What changed

- distribuicao: Quando o usuário instala pelo terminal do Windows com uma desinstalação em andamento, o sistema deve esperar que ela termine antes de instalar.
- distribuicao: Quando a instalação pelo terminal do Windows termina, o sistema deve conferir os arquivos essenciais e informar o que falta.
- distribuicao: O sistema não deve deixar de abrir porque faltam os arquivos usados só no Android.

## How it is known to work

- distribuicao: Sem os arquivos de fora do pacote, o aplicativo pede para instalar de novo em vez de mostrar o erro do arquivo — `test/installed.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Aplicativo abre sem o auxiliar do Android e pede para reinstalar | `npx vitest run test/installed.test.ts` | 1 |
| 2. Instalador do terminal espera a desinstalação e confere os arquivos | `npx vitest run test/release.test.ts` | 1 |

## Scope

- src/main/installed.ts
- src/main/index.ts
- src/main/android/index.ts
- test/installed.test.ts
- scripts/install.ps1
- scripts/check-terminal.ps1

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured

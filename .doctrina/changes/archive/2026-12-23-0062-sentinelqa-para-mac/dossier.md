# Dossier — 0062-sentinelqa-para-mac

**SentinelQA para Mac** · lane product

**Why.** Gerar e publicar o SentinelQA também para Mac (Apple Silicon e Intel), com instalação pelo Terminal ou pelo dmg e atualização pelo aplicativo

## What changed

- distribuicao: Quando o usuário executa o comando de instalação no Terminal do Mac, o sistema deve baixar a versão do canal escolhido, conferir o SHA256 e instalar sem administrador.
- distribuicao: Quando a versão nova é aplicada no Mac, o sistema deve trocar o aplicativo só depois de ele fechar e voltar à versão anterior se a troca falhar.
- distribuicao: O sistema não deve oferecer uma versão que não tem instalador para o sistema e o processador do usuário.
- distribuicao: O sistema não deve instalar no Mac um download cujo SHA256 não confere com o publicado.

## How it is known to work

- distribuicao: A troca no Mac espera o aplicativo fechar, recusa um download adulterado e desfaz uma troca que falhou — `test/mac-update.test.ts`
- distribuicao: O comando do Terminal escolhe a versão mais nova do canal e recusa um download adulterado — `test/mac.test.ts`
- distribuicao: Cada sistema e processador só recebe uma versão que tem o instalador dele — `test/updates.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Atualização, caminhos e menu do Mac | `npx vitest run test/mac.test.ts test/mac-update.test.ts test/updates.test.ts test/updater.test.ts` | 1 |
| 2. Instaladores, comando do Terminal, workflow e README | `npx vitest run test/release.test.ts` | 1 |

## Scope

- src/**
- test/mac.test.ts
- test/mac-update.test.ts
- test/updates.test.ts
- scripts/**
- .github/workflows/release.yml
- electron-builder.yml
- package.json
- README.md
- test/release.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured

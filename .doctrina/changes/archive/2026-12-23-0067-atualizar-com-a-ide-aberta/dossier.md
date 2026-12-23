# Dossier — 0067-atualizar-com-a-ide-aberta

**Atualizar com a IDE aberta** · lane product

**Why.** A atualização no Windows falha com o código 2 quando uma IDE ligada ao SentinelQA reabre o processo dele no meio da troca

## What changed

- distribuicao: Quando a versão nova é aplicada no Windows com uma IDE ligada ao SentinelQA, o sistema deve concluir a troca mesmo que a IDE reabra o processo dele.
- distribuicao: Quando outro programa impede a troca de versão no Windows, o sistema deve manter a versão anterior funcionando e informar quais programas fechar.

## How it is known to work

- no criterion was proven by this change

| Task | Proven by | Runs |
|---|---|---|
| 1. Instalador que troca a versão com a IDE aberta e devolve a anterior se não conseguir | `node --check scripts/check-install.mjs` | 1 |

## Scope

- build/installer.nsh
- scripts/check-install.mjs

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured

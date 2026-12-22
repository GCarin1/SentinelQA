# Dossier — 0029-testes-em-paralelo-e-video-da-falha

**Testes em paralelo e vídeo da falha** · lane product

**Why.** Executar todos escolhe quantos testes rodam juntos, mostra o andamento do grupo, interrompe tudo de uma vez e distribui as janelas; e um teste que falha em navegador externo guarda o vídeo da execução

## What changed

- testes: Quando o usuário executa vários testes em navegador externo, o sistema deve rodar ao mesmo tempo o número de testes escolhido e mostrar o andamento do grupo.
- testes: Quando o usuário interrompe a execução em grupo, o sistema deve encerrar os testes em andamento e não iniciar os que faltam.
- testes: Quando um teste falha em navegador externo com a gravação ligada, o sistema deve guardar o vídeo da execução e permitir ver e salvar em arquivo.
- testes: O sistema não deve manter o vídeo de um teste que passou, foi editado ou foi excluído.

## How it is known to work

- testes: A execução em grupo respeita o número escolhido e informa quantos terminaram e falharam — `test/batch.test.ts`
- testes: Interromper o grupo encerra os testes em andamento e deixa os demais sem executar — `test/e2e-video.test.ts`
- testes: Um teste que falha no Chrome guarda um vídeo que o aplicativo reproduz e salva em arquivo — `test/e2e-video.test.ts`
- testes: O vídeo é apagado quando o teste passa, é editado ou é excluído — `test/failure-image.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Execução em grupo com número escolhido, andamento, interrupção e posição das janelas | `npx vitest run test/batch.test.ts` | 1 |
| 2. Vídeo da falha gravado, guardado e apagado junto com o resultado | `npx vitest run test/failure-image.test.ts` | 1 |
| 3. Prova no aplicativo e README | `xvfb-run -a npx vitest run test/e2e-video.test.ts` | 1 |

## Scope

- src/main/automation.ts
- src/main/index.ts
- src/preload/index.ts
- src/shared/**
- src/renderer/src/**
- test/batch.test.ts
- src/main/**
- src/renderer/**
- test/failure-image.test.ts
- test/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured

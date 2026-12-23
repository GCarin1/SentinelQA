# Dossier — 0041-versionamento-e-linhagem

**Versionamento e linhagem** · lane product

**Why.** Interface de versionamento ligada ao Git do projeto: branch atual, de qual nasceu, o que falta enviar e receber, mudanças em linguagem de QA, conflitos e linhagem de branches e testes

## What changed

- no spec requirement changed

## How it is known to work

- versionamento: Branch atual, origem, destino e commits a enviar e a receber conferem com o repositório — `test/git-read.test.ts`
- versionamento: Uma branch criada fora do aplicativo mostra a origem provável, e a correção do usuário permanece — `test/git-read.test.ts`
- versionamento: Mudar um passo aparece como mudança daquele passo, com antes e depois — `test/changes-text.test.ts`
- versionamento: Salvar uma versão registra só os itens escolhidos — `test/git-write.test.ts`
- versionamento: Um envio recusado por haver novidades não força nada e pede para receber antes — `test/git-write.test.ts`
- versionamento: Cancelar um conflito devolve os arquivos e a branch como estavam — `test/git-write.test.ts`
- versionamento: Descartar uma mudança guarda uma cópia que pode ser restaurada — `test/git-write.test.ts`
- versionamento: Um arquivo com um token reconhecido é recusado antes de virar versão — `test/git-write.test.ts`
- versionamento: Trocar de branch troca os testes exibidos e protege o que não foi salvo — `test/e2e-versions.test.ts`
- versionamento: Um conflito em um teste é resolvido pela interface, com a versão escolhida em cada item ou com as duas — `test/e2e-versions.test.ts`
- versionamento: Sem Git instalado, a tela oferece a instalação e o restante do aplicativo continua funcionando — `test/e2e-versions.test.ts`
- versionamento: A linhagem mostra qual branch nasceu de qual e onde o usuário está — `test/e2e-lineage.test.ts`
- versionamento: A linhagem de um teste mostra versões, autor, cópia, regras e bugs, e restaurar cria uma mudança nova — `test/e2e-lineage.test.ts`
- versionamento: Receber e enviar em uma ação recebe primeiro e para em um conflito sem enviar — `test/git-write.test.ts`
- versionamento: A troca de branch é recusada enquanto um teste executa — `test/e2e-versions.test.ts`
- versionamento: A conferência automática não pede login — `test/git-write.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Leitura do repositório: estado, branches, origem, histórico de cada item e mudanças em linguagem de QA | `npx vitest run test/git-read.test.ts test/changes-text.test.ts` | 1 |
| 2. Ações com segurança: salvar versão, enviar, receber, branches, conflito e verificação de segredos | `npx vitest run test/git-write.test.ts` | 1 |
| 3. Interface de versionamento, linhagem das branches e do teste, instalação do Git e README | `xvfb-run -a npx vitest run test/e2e-versions.test.ts test/e2e-lineage.test.ts` | 1 |

## Scope

- src/main/**
- src/shared/**
- src/preload/index.ts
- test/**
- src/renderer/src/**
- README.md

## Who authorised it

- the plan was approved by a person at a terminal on 2026-12-22 (Risk: high) — versionamento

## Cost

- not measured

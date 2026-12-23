# Dossier — 0040-projeto-playwright-em-pasta

**Projeto Playwright em pasta** · lane product

**Why.** Os testes vivem em uma pasta que é um projeto Playwright completo e executável, organizada em roteiros, telas, fluxos, base comum e dados, e o repositório é a origem do que o aplicativo mostra

## What changed

- no spec requirement changed

## How it is known to work

- projeto-de-testes: O projeto gerado compila e os testes dele passam no Playwright Test contra um site local — `test/e2e-project-run.test.ts`
- projeto-de-testes: O login roda uma vez no setup, e o arquivo de sessão está no .gitignore — `test/e2e-project-run.test.ts`
- projeto-de-testes: Gravar e reler um projeto devolve testes, telas, fluxos, dados e suítes iguais — `test/project-files.test.ts`
- projeto-de-testes: Salvar sem mudança não altera nenhum arquivo, e mudar um teste altera só os arquivos dele — `test/project-files.test.ts`
- projeto-de-testes: Uma senha escrita em um passo não aparece em nenhum arquivo do projeto — `test/project-files.test.ts`
- projeto-de-testes: Um caminho que sai da pasta e um arquivo danificado são recusados com o nome do arquivo — `test/project-files.test.ts`
- projeto-de-testes: Um código alterado à mão é marcado e só muda depois da escolha do usuário — `test/e2e-project.test.ts`
- projeto-de-testes: Uma mudança feita na pasta aparece na lista sem reabrir o aplicativo — `test/e2e-project.test.ts`
- projeto-de-testes: Criar um projeto a partir dos testes atuais mantém os originais — `test/e2e-project.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Formato estruturado, geração do projeto em camadas e senhas trocadas por dados | `npx vitest run test/project-files.test.ts` | 1 |
| 2. Projeto gerado compila e passa no Playwright Test | `xvfb-run -a npx vitest run test/e2e-project-run.test.ts` | 1 |
| 3. Projeto como origem dos testes: abrir, salvar, acompanhar a pasta e tratar edição à mão, com a interface e o README | `xvfb-run -a npx vitest run test/e2e-project.test.ts test/e2e-organize.test.ts` | 1 |

## Scope

- src/main/**
- src/shared/**
- src/preload/index.ts
- test/**
- package.json
- package-lock.json
- src/renderer/src/**
- README.md
- .doctrina/product.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured

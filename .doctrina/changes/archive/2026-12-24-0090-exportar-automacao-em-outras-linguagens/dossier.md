# Dossier — 0090-exportar-automacao-em-outras-linguagens

**Exportar automação em outras linguagens** · lane product

**Why.** Exportar os testes e o projeto em outras linguagens e ferramentas, como Python, Ruby, Cypress, Selenium e Robot Framework

## What changed

- exportacao: Quando o usuário exporta testes, o sistema deve oferecer TypeScript com Playwright, Python com Playwright, Python com Selenium, Ruby com Selenium, JavaScript com Cypress e Robot Framework.
- exportacao: Quando o usuário escolhe uma linguagem diferente de TypeScript, o sistema deve gravar uma pasta nova pronta para rodar, com os testes escolhidos, os fluxos que eles usam, os ambientes e as instruções.
- exportacao: Quando um teste tem um passo que a ferramenta escolhida não faz, o sistema deve exportá-lo marcado para pular e mostrar o motivo.
- exportacao: O sistema não deve gravar no código exportado uma senha, nem um dado que os testes escolhidos não usam.
- exportacao: O sistema não deve exportar um teste incompleto como se ele conferisse tudo.

## How it is known to work

- no criterion was proven by this change

| Task | Proven by | Runs |
|---|---|---|
| 1. Gerador das cinco linguagens e arquivos de apoio | `npx vitest run test/automation-code.test.ts` | 1 |
| 2. Janela que escolhe a linguagem | `npx tsc --noEmit` | 1 |
| 3. README explica as linguagens e os limites | `grep -q 'Robot Framework' README.md` | 1 |

## Scope

- src/shared/automation-code.ts
- src/shared/automation.ts
- src/shared/project-code.ts
- src/main/exporter.ts
- src/main/driver-scripts.ts
- src/main/support/
- test/automation-code.test.ts
- test/automation-sample.ts
- src/renderer/src/ExportDialog.tsx
- src/renderer/src/TestsPage.tsx
- src/renderer/src/TestDetail.tsx
- src/renderer/src/styles/telas.css
- src/shared/types.ts
- src/main/index.ts
- src/preload/index.ts
- test/e2e-tests-list.test.ts
- test/e2e-agent.test.ts
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured

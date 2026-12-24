# Dossier — 0080-armazenamento-notificacoes-abertura-e

**Armazenamento, notificações, abertura e diagnóstico** · lane chore

**Why.** Ver e limpar o armazenamento, escolher as notificações, o que acontece ao abrir o aplicativo e gerar um diagnóstico sem dados pessoais

## What changed

- perfil: O sistema deve mostrar o espaço usado por vídeos, telas de falha e histórico e permitir que o usuário apague cada um.
- perfil: O sistema deve permitir que o usuário escolha quais avisos do sistema recebe, com ou sem som.
- perfil: O sistema deve permitir que o usuário escolha a página inicial, se o último projeto reabre e se o aplicativo abre com o computador.
- perfil: O sistema deve mostrar o texto exato do diagnóstico antes de salvá-lo em um arquivo.
- perfil: Quando o usuário liga a limpeza automática, o sistema deve dizer o que será apagado e pedir confirmação.
- perfil: Quando o usuário clica em um aviso, o sistema deve abrir o que ele cita sem descartar o que não foi salvo.
- perfil: O sistema não deve apagar arquivos fora da pasta de falhas dele, também quando ela foi trocada por um atalho.
- perfil: O sistema não deve incluir no diagnóstico nomes, endereços, textos ou caminhos da pessoa, nem enviá-lo a um servidor.
- perfil: O sistema não deve mostrar em um aviso o que a IA escreveu nem um dado sensível.

## How it is known to work

- perfil: A limpeza só tira o que promete, respeita o prazo e mantém o gasto do mês — `test/storage.test.ts`
- perfil: O teste limpo diz o que houve, e cancelar o prazo não apaga nada — `test/e2e-aplicativo.test.ts`
- perfil: Cada opção desliga o seu aviso, e nenhum mostra dado sensível — `test/notices.test.ts`
- perfil: O aplicativo abre na página escolhida, e o projeto só reabre quando está marcado — `test/e2e-aplicativo.test.ts`
- perfil: Nada do que a pessoa escreveu chega ao diagnóstico, e a tela mostra o texto que é salvo — `test/diagnostic.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Armazenamento, avisos, abertura e diagnóstico | `npm run build && xvfb-run -a npx vitest run test/storage.test.ts test/notices.test.ts test/diagnostic.test.ts test/e2e-aplicativo.test.ts` | 1 |

## Scope

- README.md
- src/main/automation.ts
- src/main/autostart.ts
- src/main/diagnostic.ts
- src/main/index.ts
- src/main/notices.ts
- src/main/projects.ts
- src/main/storage.ts
- src/main/store.ts
- src/main/vault.ts
- src/preload/index.ts
- src/renderer/src/AgentPanel.tsx
- src/renderer/src/AgentSpending.tsx
- src/renderer/src/App.tsx
- src/renderer/src/EnvironmentBand.tsx
- src/renderer/src/SettingsPage.tsx
- src/renderer/src/TestDetail.tsx
- src/renderer/src/TestsPage.tsx
- src/renderer/src/main.tsx
- src/renderer/src/settings/DiagnosticBlock.tsx
- src/renderer/src/settings/NoticesBlock.tsx
- src/renderer/src/settings/StartBlock.tsx
- src/renderer/src/settings/StorageBlock.tsx
- src/renderer/src/settings/common.tsx
- src/renderer/src/styles/telas.css
- src/shared/diagnostic.ts
- src/shared/notices.ts
- src/shared/storage.ts
- src/shared/types.ts
- test/diagnostic.test.ts
- test/e2e-aplicativo.test.ts
- test/e2e-spending.test.ts
- test/notices.test.ts
- test/storage.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured

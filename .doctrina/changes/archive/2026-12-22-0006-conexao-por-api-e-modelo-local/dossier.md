# Dossier — 0006-conexao-por-api-e-modelo-local

**Conexão por API e modelo local** · lane product

**Why.** Conexão por chave de API (Anthropic e compatível com OpenAI) e por modelo local (Ollama e LM Studio), com a chave no cofre do sistema

## What changed

- conectores-de-agente: Quando o usuário escolhe a conexão por API, o sistema deve conectar à Anthropic ou a um servidor compatível com a API da OpenAI.
- conectores-de-agente: O sistema não deve devolver uma chave guardada à interface.
- conectores-de-agente: O sistema não deve enviar uma chave por conexão sem criptografia para outro computador.
- conectores-de-agente: Quando o endereço do servidor muda para outro, o sistema deve apagar a chave guardada para o anterior.

## How it is known to work

- conectores-de-agente: As conexões por API e modelo local usam o modelo escolhido e mostram o motivo quando falham — `test/api-connectors.test.ts`
- conectores-de-agente: Sem cofre no sistema, a chave não é gravada — `test/api-connectors.test.ts`
- conectores-de-agente: Trocar de servidor apaga a chave do servidor anterior — `test/e2e-ide.test.ts`
- conectores-de-agente: A chave não volta em mensagens de erro nem segue um redirecionamento para outro servidor — `test/api-connectors.test.ts`
- perfil: O arquivo de perfil não leva nem traz endereços de servidores de IA — `test/profile.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Cofre de chaves | `npx vitest run test/api-connectors.test.ts test/profile.test.ts` | 1 |
| 2. Conectores por API e modelo local | `npx vitest run test/api-connectors.test.ts test/connectors.test.ts` | 1 |
| 3. Configurações com chave, endereço e modelo | `npm run build` | 1 |

## Scope

- src/main/vault.ts
- src/main/http.ts
- src/main/index.ts
- src/main/profile.ts
- test/api-connectors.test.ts
- test/profile.test.ts
- src/main/agents/**
- src/shared/types.ts
- src/renderer/src/**
- test/e2e-ide.test.ts
- test/system.ts
- README.md

## Who authorised it

- the plan was approved by a person at a terminal on 2026-12-22 (Risk: high) — conectores-de-agente

## Cost

- not measured

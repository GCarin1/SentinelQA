# Dossier — 0061-teto-de-gasto-da-ia

**Teto de gasto da IA** · lane product

**Why.** Teto de gasto da IA por execução e por mês, em dólares: avisa em 80% e pausa perguntando em 100%

## What changed

- modo-agente: Quando o usuário define um limite de gasto por execução ou por mês, o sistema deve avisar no agente quando 80% dele for usado.
- modo-agente: Quando um limite de gasto é alcançado, o agente deve parar antes do próximo pedido à IA e esperar que o usuário escolha entre aumentar o limite, continuar só aquela execução ou parar com o que já foi salvo.
- modo-agente: Quando o limite do mês foi alcançado, o sistema deve recusar com o motivo um novo pedido a uma conexão cobrada e permitir o uso de um modelo local.
- modo-agente: O sistema não deve retomar um agente parado no limite de gasto por uma orientação ou por um pedido para concluir.
- modo-agente: O sistema não deve tratar um custo desconhecido como zero; deve dizer que ele não conta no limite.
- modo-agente: Quando o mês vira com um agente parado no limite do mês, o agente deve seguir sem a ação do usuário.
- observabilidade: Quando a conexão informa só o consumo e o usuário informou o preço do modelo, o sistema deve calcular o custo por eles e apresentá-lo como estimativa.
- observabilidade: Quando o usuário consulta o gasto do mês, o sistema deve mostrar o total, o limite e o valor de cada conexão, com as execuções de custo desconhecido.
- observabilidade: Quando a IA responde, o sistema deve gravar o custo da resposta na hora.

## How it is known to work

- modo-agente: No limite, nenhum pedido a mais chega à IA até o usuário decidir, e cada escolha tem o efeito descrito — `test/spending.test.ts`
- modo-agente: O usuário define os limites na tela, vê o aviso de 80%, a parada e continua o agente — `test/e2e-spending.test.ts`
- modo-agente: Com o mês esgotado, agente, texto de bug e correção por IA são recusados, e o modelo local passa — `test/spending.test.ts`
- observabilidade: O gasto do mês soma cada resposta uma vez e continua certo depois de fechar o aplicativo e na virada do mês — `test/spending.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Regras dos limites, custo pelo preço informado, soma do mês e parada do agente | `npx vitest run test/spending.test.ts` | 1 |
| 2. Limites e preços em Configurações, avisos e decisão no painel do agente, e README | `xvfb-run -a npx vitest run test/e2e-spending.test.ts` | 1 |

## Scope

- src/main/**
- src/shared/**
- src/preload/index.ts
- test/**
- src/renderer/src/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured

# Spec — observabilidade

**Capability:** observabilidade
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC4
**Depends on:** captura-de-bugs, testes, modo-agente
**Last updated:** 2026-12-22
**Version:** 0.5.0

## Purpose

Página que mostra a saúde do trabalho de QA e o que o agente fez.

## Requirements (EARS)

### Ubiquitous

- O sistema deve oferecer uma página de observabilidade com bugs, taxa de aprovação e execuções de teste.
- O sistema deve exibir as ações, o tempo e o custo da atividade do agente.
- O sistema deve mostrar, por teste salvo e no período, falhas, taxa de falha, duração média e se é instável.

### Event-driven

- Quando o conector não informa o custo, o sistema deve indicar que o custo não está disponível.
- Quando o usuário escolhe um período, o sistema deve recalcular todos os números e gráficos da página para ele.
- Quando o usuário abre uma execução com IA, o sistema deve mostrar quantos pedidos foram feitos, o tamanho do maior e a média de cada parte.
- Quando a conexão informa só o consumo e o usuário informou o preço do modelo, o sistema deve calcular o custo por eles e apresentá-lo como estimativa.
- Quando o usuário consulta o gasto do mês, o sistema deve mostrar o total, o limite e o valor de cada conexão, com as execuções de custo desconhecido.
- Quando a IA responde, o sistema deve gravar o custo da resposta na hora.

## Acceptance criteria

1. [verified] Os totais de bugs e de execuções coincidem com os registros do banco local. — verified by `test/e2e-data.test.ts`
2. [verified] Uma execução do agente aparece com ações e duração. — verified by `test/e2e-data.test.ts`
3. [verified] Uma execução sem custo informado mostra custo indisponível em vez de zero. — verified by `test/metrics.test.ts`
4. [verified] As execuções são somadas pelo dia local, e a soma da tabela é igual ao total — verified by `test/e2e-data.test.ts`
5. [verified] Os testes aparecem da maior para a menor taxa de falha, e os instáveis são apontados — verified by `test/metrics.test.ts`
6. [verified] Escolher um teste na lista abre esse teste — verified by `test/e2e-examples.test.ts`
7. [verified] A execução mostra o tamanho dos pedidos por parte — verified by `test/e2e-lessons.test.ts`
8. [verified] O gasto do mês soma cada resposta uma vez e continua certo depois de fechar o aplicativo e na virada do mês — verified by `test/spending.test.ts`

## Maturity

**MVP (committed):**

- Métricas de QA e histórico do agente por período.

**Future (aspirational, not committed):**

- Alertas e painéis personalizados.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.

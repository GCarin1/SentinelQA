# Dossier — 0045-agente-reaproveita-testes

**Agente reaproveita testes** · lane product

**Why.** O agente reaproveita os testes salvos: repete o caminho e o login de um teste, com a senha guardada, e aponta o teste que já cobre o pedido em vez de refazer

## What changed

- modo-agente: Quando o usuário faz um pedido ao agente, o sistema deve mostrar à IA os passos dos testes salvos ligados ao pedido, sem as senhas, e permitir que ela repita um trecho deles.
- modo-agente: Quando um teste salvo já cobre o pedido, o agente deve apontar esse teste em vez de refazer o cenário.
- modo-agente: Quando o agente deixa um campo de senha em branco, o sistema deve usar a senha de um teste salvo do mesmo endereço que preencheu os mesmos dados antes dela.
- modo-agente: O sistema não deve enviar à IA a senha guardada em um teste nem usar a senha de um usuário para outro.
- modo-agente: O agente não deve encerrar para pedir uma senha que um teste salvo já tem sem antes receber a indicação desse teste.

## How it is known to work

- modo-agente: Com um login gravado, um pedido que traz só o documento repete o login salvo, cria o cenário novo e o teste passa, sem a senha chegar à IA — `test/e2e-reuse.test.ts`
- modo-agente: Um pedido que um teste salvo já cobre aponta esse teste e não cria outro — `test/e2e-reuse.test.ts`
- modo-agente: A senha salva só vale para os mesmos dados e o mesmo endereço, e um teste de recusa não a fornece — `test/reuse.test.ts`
- modo-agente: Um CPF, um valor ou uma data no pedido não são lidos como endereço — `test/reuse.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Caminhos salvos, senha, repetição de pedido e README | `xvfb-run -a npx vitest run test/reuse.test.ts test/agent.test.ts test/e2e-reuse.test.ts` | 1 |

## Scope

- src/main/**
- src/shared/**
- test/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured

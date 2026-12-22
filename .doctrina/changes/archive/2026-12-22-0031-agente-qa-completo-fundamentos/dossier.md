# Dossier — 0031-agente-qa-completo-fundamentos

**Agente de QA completo: fundamentos de ISTQB, contexto por pedido, dúvidas entre documento e tela, vários cenários com testes negativos por execução e métodos reutilizáveis entre os testes** · lane product

**Why.** Agente de QA completo: fundamentos de ISTQB, contexto por pedido, dúvidas entre documento e tela, vários cenários com testes negativos por execução e métodos reutilizáveis entre os testes

## What changed

- base-de-conhecimento: Quando o usuário responde a uma dúvida, o sistema deve fornecer a resposta ao agente nos pedidos seguintes, junto com as especificações.
- modo-agente: Quando o usuário inicia um agente, o sistema deve aceitar um contexto opcional e os documentos que servem de referência para aquele pedido.
- modo-agente: Quando o pedido não traz endereço, o sistema deve testar o site aberto no navegador embutido ou, sem nenhum, pedir que o usuário abra um.
- modo-agente: Quando o agente explora o sistema, o sistema deve cobrar ao menos um cenário negativo antes da conclusão.
- modo-agente: Quando o agente conclui um cenário e segue para outro, o sistema deve salvar um teste por cenário e, em navegador externo, começar o seguinte com a sessão limpa.
- modo-agente: Quando a tela diverge de um documento, o sistema deve registrar uma dúvida com o que diz o documento e o que mostra a tela, sem tratá-la como bug.
- modo-agente: Quando o agente vai repetir passos que um método já cobre, o sistema deve permitir que ele execute o método.
- modo-agente: O sistema não deve salvar um teste igual a outro já salvo; deve indicar o existente.
- modo-agente: O sistema não deve registrar de novo uma dúvida que já está aberta.
- perfil: Quando o usuário exporta e importa o perfil, o sistema deve levar os métodos e as dúvidas, sem trocar um método deste computador por outro de mesmo nome.
- ponte-ide: Quando o agente da IDE consulta as especificações, o sistema deve informar também os métodos existentes e aceitar o uso deles.
- testes: Quando o agente aponta uma sequência de passos reutilizável, o sistema deve guardá-la como método com parâmetros e trocar por ela a mesma sequência nos testes salvos.
- testes: Quando um teste usa um método, o sistema deve executar os passos dele com os valores do teste e indicar em qual passo do método houve falha.
- testes: Quando o usuário aprova a correção de um elemento que está em um método, o sistema deve corrigir o método para todos os testes que o usam.
- testes: Quando o usuário exporta um teste que usa métodos, o sistema deve gravar os métodos como funções em um arquivo comum, sem repeti-los no teste.
- testes: O sistema não deve guardar senha em um método nem dois métodos com os mesmos passos.
- testes: O sistema não deve quebrar testes quando um método é desfeito; deve devolver os passos a cada teste.

## How it is known to work

- base-de-conhecimento: A base cobre as técnicas de caixa-preta, a exploração, os níveis de teste e a automação sem redundância — `test/agent.test.ts`
- base-de-conhecimento: Uma dúvida mostra documento e tela, e a resposta do usuário chega ao agente seguinte — `test/e2e-qa.test.ts`
- modo-agente: O contexto e os documentos escolhidos chegam à IA, e o endereço vem do site aberto quando o pedido não traz um — `test/e2e-qa.test.ts`
- modo-agente: Uma exploração salva um teste do caminho principal e outro negativo, cada um reexecutável sozinho — `test/e2e-qa.test.ts`
- modo-agente: Uma exploração sem cenário negativo é devolvida ao agente uma vez antes de terminar — `test/e2e-qa.test.ts`
- modo-agente: Um cenário igual a um teste salvo não gera outro teste — `test/e2e-qa.test.ts`
- modo-agente: Plano, dúvidas e métodos malformados na resposta da IA são ignorados sem perder o resto — `test/agent.test.ts`
- perfil: Um método importado com nome já usado entra com outro nome, e os testes importados apontam para ele — `test/profile.test.ts`
- ponte-ide: O agente da IDE lê e usa um método salvo — `test/e2e-ide.test.ts`
- testes: Uma sequência vira método, a senha vira parâmetro e os testes que a repetiam passam a usá-lo — `test/methods.test.ts`
- testes: Os passos expandidos de um teste com métodos são iguais aos passos originais — `test/methods.test.ts`
- testes: O código exportado importa os métodos de um arquivo comum e compila — `test/methods.test.ts`
- testes: Uma correção aprovada em um teste vale para os outros que usam o mesmo método — `test/e2e-qa.test.ts`
- testes: Desfazer um método mantém os testes executáveis — `test/methods.test.ts`
- testes: Voltar, recarregar e conferir campo recusado ou botão desabilitado funcionam no embutido e no Chrome — `test/e2e-qa.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Métodos: extração, reuso, execução, correção, perfil e exportação | `npx vitest run test/methods.test.ts test/profile.test.ts test/steps.test.ts` | 1 |
| 2. Agente: fundamentos, plano, contexto, vários cenários, negativos e dúvidas | `npx vitest run test/agent.test.ts test/steps.test.ts` | 1 |
| 3. Telas de contexto, dúvidas e métodos, prova no aplicativo e README | `xvfb-run -a npx vitest run test/e2e-qa.test.ts` | 1 |

## Scope

- src/shared/**
- src/main/**
- test/**
- src/preload/**
- src/renderer/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured

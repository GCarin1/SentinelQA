# Dossier — 0032-ferramentas-de-api-cobertura-acessibilidade-e

**Ferramentas de API, cobertura, acessibilidade e comparação visual** · lane product

**Why.** Filtrar chamadas de API na Rede e no Console, detalhe completo, copiar como cURL e HAR, criar teste a partir da requisição, cabeçalhos e campos do JSON no teste de API, simular respostas da API, etiquetas e filtro por resultado nos testes, matriz de cobertura, verificação de acessibilidade e comparação visual

## What changed

- base-de-conhecimento: Quando o usuário abre a cobertura, o sistema deve listar as regras de cada documento com os testes ligados e o resultado deles.
- base-de-conhecimento: Quando uma regra ligada a um teste muda ou some do documento, o sistema deve avisar que a ligação se perdeu.
- modo-agente: Quando o agente testa como a tela reage a uma falha de integração, o sistema deve permitir que ele simule a resposta da API e gravar a simulação no teste.
- modo-agente: Quando o agente salva um teste e indica as regras conferidas, o sistema deve ligar o teste às regras que existem nos documentos e ignorar as demais.
- navegador: Quando o usuário filtra as requisições por tipo, endereço, método, status, domínio ou duração, o sistema deve exibir só as que atendem a todos os filtros e quantas são do total.
- navegador: Quando o usuário filtra o console por tipo ou texto, o sistema deve exibir só as mensagens que atendem ao filtro.
- navegador: Quando o usuário abre uma requisição, o sistema deve exibir os cabeçalhos enviados e recebidos, o corpo e a resposta, com o JSON formatado.
- navegador: Quando o usuário copia uma requisição como cURL ou exporta a lista em HAR, o sistema deve aplicar o mascaramento quando ele está ligado.
- navegador: Quando o usuário simula a resposta de uma API, o sistema deve entregar à página a resposta, a demora ou a falha escolhida e marcar a chamada como simulada.
- navegador: Quando o usuário verifica a acessibilidade da página, o sistema deve listar os problemas por gravidade e permitir abrir um bug a partir de um elemento.
- navegador: Enquanto houver uma simulação ligada, o sistema deve exibi-la acima do site com a opção de voltar às respostas reais.
- navegador: O sistema não deve criar um teste a partir de uma resposta simulada.
- perfil: Quando o usuário exporta o perfil, o sistema deve incluir etiquetas, regras conferidas e passos de simulação, sem as imagens aprovadas.
- ponte-ide: Quando o agente da IDE simula uma API ou informa as regras conferidas, o sistema deve tratar o pedido como o do agente do aplicativo.
- testes: Quando o usuário cria um teste a partir de uma requisição, o sistema deve gerar um passo de API com método, endereço, cabeçalhos, corpo e status, e guardar as credenciais fora do Gherkin.
- testes: Quando um passo de API declara campos do JSON, o sistema deve conferir cada um na resposta e informar o valor recebido quando ele difere.
- testes: Quando um teste tem um passo de simulação, o sistema deve aplicá-la às chamadas da página até o passo que a encerra ou o fim do cenário.
- testes: Quando um teste compara a tela, o sistema deve falhar se a mudança em relação à imagem aprovada passar do limite e exibir a aprovada, a atual e a diferença.
- testes: Quando o usuário aprova a tela atual, o sistema deve usá-la como referência para o mesmo teste, navegador e viewport.
- testes: Quando o usuário filtra os testes por resultado ou etiqueta, o sistema deve exibir e executar em grupo só os que atendem ao filtro.
- testes: O sistema não deve aplicar a um teste a simulação que o usuário ligou no navegador.
- testes: O sistema não deve aprovar uma tela sem o pedido do usuário.

## How it is known to work

- base-de-conhecimento: As regras saem de itens de lista, cenários, operações de API e frases de obrigação — `test/coverage.test.ts`
- base-de-conhecimento: Ligar um teste a uma regra muda o estado dela e o total coberto — `test/e2e-quality.test.ts`
- modo-agente: O agente simula a lista vazia, salva o teste e ele roda sozinho, ligado à regra do documento — `test/e2e-quality.test.ts`
- navegador: Os filtros de requisições combinam e lembram a última escolha — `test/e2e-api.test.ts`
- navegador: O cURL e o HAR saem sem senhas, tokens e dados pessoais com o mascaramento ligado — `test/e2e-api.test.ts`
- navegador: Erro 500, lista vazia e volta às respostas reais aparecem na página — `test/e2e-api.test.ts`
- navegador: Uma chamada simulada para outro servidor chega à página — `test/e2e-api.test.ts`
- navegador: O console filtra por tipo e por texto sem diferenciar acentos — `test/e2e-api.test.ts`
- navegador: Um problema de acessibilidade vira bug com o elemento, a captura e o que corrigir — `test/e2e-quality.test.ts`
- perfil: Etiquetas, regras conferidas e passos novos voltam iguais ao importar, e valores inválidos são recusados — `test/profile.test.ts`
- ponte-ide: O agente da IDE simula uma API, confere campos do JSON e salva um teste ligado à regra do documento — `test/e2e-ide.test.ts`
- testes: Um teste criado de uma requisição repete a chamada com as credenciais e não as mostra — `test/e2e-api.test.ts`
- testes: Um campo do JSON diferente do esperado falha com o valor recebido — `test/e2e-api.test.ts`
- testes: Um teste com simulação dá o mesmo resultado no embutido e no Chrome, e a simulação do usuário volta depois — `test/e2e-api.test.ts`
- testes: A tela sem mudança passa e a tela alterada falha, no embutido e no Chrome, sem contar o elemento ignorado — `test/e2e-quality.test.ts`
- testes: Etiquetas e resultado filtram a lista, e o agendamento aceita uma etiqueta — `test/e2e-quality.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Rede: filtro, detalhe, cURL, HAR, teste a partir da requisição e campos do JSON | `npx vitest run test/network.test.ts test/api-step.test.ts test/steps.test.ts test/data.test.ts` | 1 |
| 2. Simulação de respostas, etiquetas, cobertura e comparação visual no motor e no perfil | `npx vitest run test/simulate.test.ts test/coverage.test.ts test/visual.test.ts test/profile.test.ts test/agent.test.ts` | 1 |
| 3. Telas de Rede, Console, Acessibilidade, Testes e Cobertura, prova no aplicativo e README | `xvfb-run -a npx vitest run test/e2e-api.test.ts test/e2e-quality.test.ts` | 1 |

## Scope

- src/shared/**
- src/main/**
- src/preload/**
- test/**
- src/renderer/**
- README.md
- package.json
- package-lock.json

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured

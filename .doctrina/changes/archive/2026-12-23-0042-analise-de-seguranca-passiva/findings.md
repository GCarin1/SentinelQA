# Findings — 0042-analise-de-seguranca-passiva

- **Reviewer:** subagente revisor, somente leitura

## Findings

- correctness: um problema pior herdava a gravidade do primeiro da mesma regra. Corrigido: CORS com null e formulário com senha têm regra própria.
- correctness: um aceite escondia outro problema no mesmo lugar. Corrigido: o lugar diz a página, o servidor e o tipo do erro. O nosniff segue por servidor, porque o nome do arquivo muda a cada publicação.
- availability: nomes, respostas e scripts estranhos travavam o aplicativo por segundos. Corrigido: padrões com tamanho limitado e tempo máximo em cada grupo.
- privacy: nomes de cookie, de parâmetro e de chave, endereço de script e endereço da página podiam trazer dado pessoal ou token. Corrigido. Uma página com código secreto no caminho não vira teste.
- correctness: no projeto exportado, um pedido sem fim prendia o teste, a análise vinha cedo demais e uma resposta simulada contava. Corrigido, com teste no Playwright.
- correctness: frame-ancestors aberto, CSP com https://*, nosniff repetido, upgrade-insecure-requests, rede interna, Referrer-Policy repetido e nome de biblioteca com sufixo eram lidos errado. Corrigido.
- coverage: tokens como reset_token e api_key, cookies do ASP.NET e do WordPress, cookies presos a um caminho e erros do PHP em página 200 não eram vistos. Corrigido.
- correctness: números comuns viravam cartão. Reduzido às bandeiras conhecidas e, em outros sites, ao parâmetro com nome de cartão.
- security: texto da página podia virar título ou imagem no relato. Corrigido.
- regression: resultados antigos de acessibilidade sumiam sem o tipo. Corrigido.
- rejected: o Chrome externo pedir um script de novo não aconteceu na prova com preload, sem cache e com cache.
- accepted: uma página que troca as próprias funções do navegador ainda consegue esconder um defeito. A análise serve a quem testa o próprio sistema.
- tests: test/e2e-ui.test.ts contava o campo antes de a tela redesenhar, com a máquina ocupada. Agora espera ele sumir.
- untested: voltar pelo histórico do navegador embutido, Windows e o resto do Chrome instalado.

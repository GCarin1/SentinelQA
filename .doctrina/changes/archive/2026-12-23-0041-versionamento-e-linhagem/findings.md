# Findings — 0041-versionamento-e-linhagem

- **Reviewer:** subagente revisor, com um modelo diferente do que implementou, somente leitura

## Findings

- error-path: a retomada depois de uma queda no meio da junção apagava o que a pessoa mexeu desde então. Corrigido: o que difere vai para Descartadas, e arquivos que não são da junção ficam onde estão — Repro: `npx vitest run test/git-guard.test.ts -t "queda no meio"`
- error-path: uma junção que não podia ser desfeita na hora prendia o repositório e culpava outro programa. Corrigido: a tela explica e tenta de novo — Repro: `npx vitest run test/git-guard.test.ts -t "queda no meio"`
- edge-case: descartar em um projeto sem versão apagava a base dele. Corrigido: recusado — Repro: `npx vitest run test/git-guard.test.ts -t "ainda não tem versão"`
- security: uma versão salva fora do aplicativo com senha ou token era enviada. Corrigido: enviar confere tudo o que ainda não foi, inclusive o histórico e as mensagens — Repro: `npx vitest run test/git-guard.test.ts -t "não é enviada"`
- security: um segredo com aspas ou barra, ou em arquivo UTF-16, não era reconhecido. Corrigido — Repro: `npx vitest run test/git-guard.test.ts -t "aspas e barras"`
- security: a configuração do repositório executava programas ao abrir o projeto. Corrigido: hooks não rodam, e as outras configurações desse tipo são recusadas — Repro: `npx vitest run test/git-guard.test.ts -t "não executa um programa"`
- concurrency: um teste que começava durante a busca não impedia a junção. Corrigido: nada começa durante uma operação de versões, e ela confere de novo antes de mexer na pasta — Repro: `npx vitest run test/git-guard.test.ts -t "durante a busca"`
- edge-case: receber ou trocar de branch passava por cima de um arquivo ignorado, como o .env. Corrigido: recusado, com o nome do arquivo — Repro: `npx vitest run test/git-guard.test.ts -t "só existe aqui"`
- security: um atalho recebido do repositório levaria a gravação para fora da pasta. Corrigido: recusado — Repro: `npx vitest run test/git-guard.test.ts -t "atalho"`
- edge-case: fora de uma branch, a tela não oferecia saída. Corrigido: a lista de branches aparece, e as mudanças podem ir junto
- performance: 300 branches travavam a interface por mais de 3 segundos. Corrigido — Repro: `npx vitest run test/git-guard.test.ts -t "centenas"`
- error-path: voltar um teste a uma versão antiga perdia a mudança não salva. Corrigido: ela vai para Descartadas — Repro: `npx vitest run test/git-guard.test.ts -t "guarda a mudança"`
- spec: a prévia da publicação mostrava só quantidades. Corrigido: lista os itens e avisa sobre arquivos que não são do SentinelQA
- edge-case: restaurar um descarte antigo pode desfazer uma versão salva depois. Aceito: volta como mudança a salvar, visível e recuperável, e o aviso pede para conferir
- error-path: receber uma exclusão ou renomeação falhava e prendia o repositório. Corrigido: só o que a junção não preparou entra no índice — Repro: `npx vitest run test/git-write.test.ts -t "a junção se faz sozinha"`
- edge-case: dados acrescentados dos dois lados pediam escolha no `.env.example`, que é gerado. Corrigido — Repro: `npx vitest run test/git-write.test.ts -t "acrescentados dos dois lados"`

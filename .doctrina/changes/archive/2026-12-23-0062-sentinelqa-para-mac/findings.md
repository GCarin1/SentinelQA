# Findings — 0062-sentinelqa-para-mac

- **Reviewer:** subagente revisor, somente leitura

## Findings

- correctness: a ponte com a IDE é o mesmo executável, e o instalador dizia que o aplicativo estava aberto. Corrigido: só o aplicativo conta.
- robustness: o instalador apagava a versão instalada antes de copiar a nova. Corrigido: copia ao lado e só então troca.
- robustness: uma sobra da troca anterior podia receber o aplicativo dentro dela. Corrigido: a troca para.
- ux: uma troca que falhava não avisava. Corrigido: a abertura seguinte explica.
- efficiency: o pacote baixado ficava no disco. Corrigido: é apagado depois de aberto.
- release: a falha em um sistema cancelava os outros. Corrigido: todos terminam, e a publicação ainda exige todos.
- accepted-risk: um desligamento do Mac entre os dois passos da troca deixa só a cópia anterior. A janela é de instantes; reinstalar pelo Terminal resolve.
- unverified: atualização real e notificações em um Mac de verdade.

# Spec — perfil

**Capability:** perfil
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC5
**Depends on:** testes
**Last updated:** 2026-12-22
**Version:** 0.11.0

## Purpose

Guarda o trabalho localmente e permite levá-lo para outra máquina, para que o usuário não fique preso à plataforma.

## Requirements (EARS)

### Ubiquitous

- O sistema deve salvar o perfil do usuário localmente, sem exigir conta.
- O arquivo de perfil deve levar também as especificações e os bugs com as capturas.
- O sistema deve mostrar o espaço usado por vídeos, telas de falha e histórico e permitir que o usuário apague cada um.
- O sistema deve permitir que o usuário escolha quais avisos do sistema recebe, com ou sem som.
- O sistema deve permitir que o usuário escolha a página inicial, se o último projeto reabre e se o aplicativo abre com o computador.
- O sistema deve mostrar o texto exato do diagnóstico antes de salvá-lo em um arquivo.
- O sistema deve permitir que o usuário escolha o tamanho do texto e a densidade das listas.
- O sistema deve permitir que o usuário veja e troque as teclas de atalho e volte às de fábrica.

### Event-driven

- Quando o usuário exporta o perfil, o sistema deve gerar um arquivo com o perfil e os testes.
- Quando o usuário importa um arquivo de perfil, o sistema deve restaurar o perfil e os testes.
- Quando o usuário importa um perfil, o sistema deve somar o que é novo e manter o que já existe.
- Quando o usuário exporta e importa o perfil, o sistema deve levar os métodos e as dúvidas, sem trocar um método deste computador por outro de mesmo nome.
- Quando o usuário exporta o perfil, o sistema deve incluir etiquetas, regras conferidas e passos de simulação, sem as imagens aprovadas.
- Quando o usuário escolhe um tema, o sistema deve mudar as cores do aplicativo na hora e abrir com elas na próxima vez.
- Quando o usuário edita um tema próprio, o sistema deve mostrar o resultado antes de salvar e avisar sobre texto com pouco contraste.
- Quando o usuário usa Ctrl+Alt+0, o sistema deve voltar ao tema Grafite, mesmo com a tela escondida por um CSS.
- Quando um perfil é importado, o sistema deve manter os ambientes deste computador e acrescentar só os que faltam.
- Quando o usuário liga a limpeza automática, o sistema deve dizer o que será apagado e pedir confirmação.
- Quando o usuário clica em um aviso, o sistema deve abrir o que ele cita sem descartar o que não foi salvo.
- Quando a janela não comporta o tamanho de texto escolhido, o sistema deve usar o maior que cabe.
- Quando o usuário escolhe uma tecla que já está em uso, o sistema deve dizer por quem e pedir confirmação antes de trocar.
- Quando um perfil importado traz mais campos para mascarar do que cabem na lista, o sistema deve informar quantos ficaram de fora.
- Quando o usuário busca nas Configurações algo que se escolhe em outra página, o sistema deve dizer onde fica e levar até lá.
- Quando a pessoa usa o atalho da busca geral ou Buscar na barra lateral, o sistema deve procurar em testes, testes manuais, bugs, telas, páginas e configurações, por nome ou número, e abrir o item escolhido.

### State-driven

- Enquanto o tema acompanha o computador, o sistema deve trocar entre claro e escuro junto com ele.

### Unwanted-behavior (must-not)

- O sistema não deve incluir credenciais no arquivo exportado.
- O sistema não deve gravar nada de um arquivo danificado ou fora do formato.
- O sistema não deve trocar o servidor de IA a partir de um arquivo de perfil.
- O sistema não deve buscar na internet nada que o CSS de um tema peça, nem mudar as cores do site testado.
- O sistema não deve apagar arquivos fora da pasta de falhas dele, também quando ela foi trocada por um atalho.
- O sistema não deve incluir no diagnóstico nomes, endereços, textos ou caminhos da pessoa, nem enviá-lo a um servidor.
- O sistema não deve mostrar em um aviso o que a IA escreveu nem um dado sensível.
- O sistema não deve aceitar como atalho uma tecla reservada ao sistema ou à escrita.
- O sistema não deve mudar o tamanho do site testado nem gravar um atalho do aplicativo como passo.

## Acceptance criteria

1. [verified] Um perfil exportado e importado em uma instalação limpa restaura preferências e testes. — verified by `test/profile.test.ts`
2. [verified] Os testes exportados são arquivos .feature e de código legíveis fora do SentinelQA. — verified by `test/profile.test.ts`
3. [verified] O arquivo exportado não contém chaves nem tokens cadastrados. — verified by `test/e2e-data.test.ts`
4. [verified] Importar o mesmo arquivo duas vezes não duplica nada — verified by `test/profile.test.ts`
5. [verified] Um arquivo danificado ou alterado é recusado por inteiro, com o motivo — verified by `test/profile.test.ts`
6. [verified] Um método importado com nome já usado entra com outro nome, e os testes importados apontam para ele — verified by `test/profile.test.ts`
7. [verified] O arquivo de perfil não leva nem traz endereços de servidores de IA — verified by `test/profile.test.ts`
8. [verified] Etiquetas, regras conferidas e passos novos voltam iguais ao importar, e valores inválidos são recusados — verified by `test/profile.test.ts`
9. [verified] Todo tema pronto tem texto com contraste mínimo de 4,5 para 1 em todas as superfícies — verified by `test/themes.test.ts`
10. [verified] O tema muda na hora, vale na próxima abertura e acompanha o modo do computador — verified by `test/e2e-themes.test.ts`
11. [verified] Um tema próprio nasce pelas cores ou por CSS, avisa sobre texto ilegível e só é guardado ao salvar — verified by `test/e2e-themes.test.ts`
12. [verified] Um CSS que esconde tudo tem saída pelo teclado — verified by `test/e2e-themes.test.ts`
13. [verified] Os temas próprios vão no arquivo de perfil e somam aos do destino — verified by `test/profile.test.ts`
14. [verified] Os ambientes daqui ficam e recebem só os dados que faltam — verified by `test/profile.test.ts`
15. [verified] A limpeza só tira o que promete, respeita o prazo e mantém o gasto do mês — verified by `test/storage.test.ts`
16. [verified] O teste limpo diz o que houve, e cancelar o prazo não apaga nada — verified by `test/e2e-aplicativo.test.ts`
17. [verified] Cada opção desliga o seu aviso, e nenhum mostra dado sensível — verified by `test/notices.test.ts`
18. [verified] O aplicativo abre na página escolhida, e o projeto só reabre quando está marcado — verified by `test/e2e-aplicativo.test.ts`
19. [verified] Nada do que a pessoa escreveu chega ao diagnóstico, e a tela mostra o texto que é salvo — verified by `test/diagnostic.test.ts`
20. [verified] O site fica no lugar e no tamanho dele em cada tamanho de texto, e o clique acerta — verified by `test/e2e-comfort.test.ts`
21. [verified] Trocar uma tecla recusa a reservada, avisa do conflito, vale na hora e volta ao padrão — verified by `test/e2e-comfort.test.ts`
22. [verified] Uma tecla inválida, repetida ou de uma ação que não existe é ignorada — verified by `test/shortcuts.test.ts`
23. [verified] A importação conta os campos para mascarar que não couberam — verified by `test/mask-fields.test.ts`
24. [verified] Depois de salvar pelo teclado, o foco continua no botão — verified by `test/e2e-agent-limits.test.ts`
25. [verified] Um teste com a senha composta por uma coluna de exemplos volta na importação — verified by `test/regression.test.ts`
26. [verified] A importação mantém a ordem dos testes e não repete um fluxo igual — verified by `test/regression.test.ts`
27. [verified] a busca acha o que fica em outra página — verified by `test/e2e-settings.test.ts`
28. [verified] A busca acha sem acento e em qualquer ordem, põe o número exato em primeiro e abre cada tipo de item pelo teclado — verified by `test/e2e-search.test.ts`

## Maturity

**MVP (committed):**

- Perfil local, exportação e importação.

**Future (aspirational, not committed):**

- Sincronização entre máquinas.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.

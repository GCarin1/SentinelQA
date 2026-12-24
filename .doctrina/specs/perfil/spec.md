# Spec — perfil

**Capability:** perfil
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC5
**Depends on:** testes
**Last updated:** 2026-12-22
**Version:** 0.7.0

## Purpose

Guarda o trabalho localmente e permite levá-lo para outra máquina, para que o usuário não fique preso à plataforma.

## Requirements (EARS)

### Ubiquitous

- O sistema deve salvar o perfil do usuário localmente, sem exigir conta.
- O arquivo de perfil deve levar também as especificações e os bugs com as capturas.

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

### State-driven

- Enquanto o tema acompanha o computador, o sistema deve trocar entre claro e escuro junto com ele.

### Unwanted-behavior (must-not)

- O sistema não deve incluir credenciais no arquivo exportado.
- O sistema não deve gravar nada de um arquivo danificado ou fora do formato.
- O sistema não deve trocar o servidor de IA a partir de um arquivo de perfil.
- O sistema não deve buscar na internet nada que o CSS de um tema peça, nem mudar as cores do site testado.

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

## Maturity

**MVP (committed):**

- Perfil local, exportação e importação.

**Future (aspirational, not committed):**

- Sincronização entre máquinas.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.

<!-- delta body below -->

# Spec — projeto-de-testes

**Capability:** projeto-de-testes
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC3, SC5
**Depends on:** testes
**Last updated:** 2026-12-22
**Version:** 0.4.0

## Purpose

Mantém os testes em uma pasta que é um projeto Playwright completo, organizada nas camadas do ISTQB, para que o time os execute e revise sem o SentinelQA.

## Requirements (EARS)

### Ubiquitous

- O sistema deve organizar o projeto em roteiros, telas, fluxos, base comum e dados, e um roteiro não deve chamar a base comum para agir na página.
- O sistema deve tratar a pasta do projeto aberto como a origem dos testes, telas, fluxos e suítes que exibe.
- O sistema deve dar a cada teste uma identidade que não muda com o nome, a pasta nem o computador.
- O sistema deve tratar o número do teste como atalho deste computador, sem gravá-lo no projeto.
- O sistema deve gerar o mesmo arquivo para o mesmo conteúdo, para que só o que mudou apareça como mudança.

### Event-driven

- Quando o usuário cria um projeto, o sistema deve gerar uma pasta que executa com `npx playwright test` depois de instalar as dependências.
- Quando o usuário cria um projeto a partir dos testes atuais, o sistema deve copiá-los com telas, fluxos, dados e etiquetas, e manter os originais.
- Quando o usuário salva um teste do projeto, o sistema deve gravar o conteúdo estruturado, o código e o Gherkin juntos.
- Quando os arquivos do projeto mudam fora do aplicativo, o sistema deve atualizar o que exibe, sem perder uma edição aberta.
- Quando o código de um teste foi alterado à mão, o sistema deve avisar e deixar o usuário escolher entre manter o código e gerar de novo.
- Quando os testes precisam de login, o sistema deve gerar um projeto de setup que entra uma vez e reaproveita a sessão, guardada fora do repositório.
- Quando um arquivo do projeto está danificado, o sistema deve dizer qual é e continuar exibindo os demais.
- Quando o aplicativo é fechado à força durante uma gravação, o sistema deve completar ou descartar a gravação inteira na próxima abertura do projeto.
- Quando o usuário abre um projeto gerado por uma versão anterior, o sistema deve atualizar o código gerado e manter o que foi alterado à mão.

### Unwanted-behavior (must-not)

- O sistema não deve gravar senhas, tokens, sessões, CPF ou CNPJ de teste nem capturas de falha na pasta do projeto.
- O sistema não deve sobrescrever um arquivo que não gerou nem um código alterado à mão sem a confirmação do usuário.
- O sistema não deve deixar um item pela metade quando a gravação falha.
- O sistema não deve incluir execuções nem bugs na pasta do projeto.
- O sistema não deve ler nem gravar fora da pasta do projeto a partir do conteúdo de um arquivo dele.
- O sistema não deve gravar na pasta do projeto uma senha escrita como número em um JSON ou no primeiro campo de um formulário.
- O sistema não deve gravar na pasta do projeto uma senha que esteja em lista, objeto, JSON em texto, XML ou conferência de um passo de API.
- O sistema não deve dar como salva uma mudança que um arquivo danificado do projeto impede de gravar.
- O sistema não deve trocar a senha de dois dados cujos nomes ou ambientes têm barra.

## Acceptance criteria

1. [verified] O projeto gerado compila e os testes dele passam no Playwright Test contra um site local — verified by `test/e2e-project-run.test.ts`
2. [verified] O login roda uma vez no setup, e o arquivo de sessão está no .gitignore — verified by `test/e2e-project-run.test.ts`
3. [verified] Gravar e reler um projeto devolve testes, telas, fluxos, dados e suítes iguais — verified by `test/project-files.test.ts`
4. [verified] Salvar sem mudança não altera nenhum arquivo, e mudar um teste altera só os arquivos dele — verified by `test/project-files.test.ts`
5. [verified] Uma senha escrita em um passo não aparece em nenhum arquivo do projeto — verified by `test/project-files.test.ts`
6. [verified] Um caminho que sai da pasta e um arquivo danificado são recusados com o nome do arquivo — verified by `test/project-files.test.ts`
7. [verified] Um código alterado à mão é marcado e só muda depois da escolha do usuário — verified by `test/e2e-project.test.ts`
8. [verified] Uma mudança feita na pasta aparece na lista sem reabrir o aplicativo — verified by `test/e2e-project.test.ts`
9. [verified] Criar um projeto a partir dos testes atuais mantém os originais — verified by `test/e2e-project.test.ts`
10. [verified] Essas senhas ficam fora da pasta, e o corpo roda igual ao original — verified by `test/project-files.test.ts`
11. [verified] As senhas saem de todos esses formatos, e o passo roda igual — verified by `test/project-files.test.ts`
12. [verified] Com o arquivo de dados danificado, salvar um dado avisa — verified by `test/project-files.test.ts`
13. [verified] Senhas de nomes com barra não se misturam, e as gravadas por versões anteriores continuam lidas — verified by `test/storage.test.ts`
14. [verified] uma gravação interrompida é completada ou descartada, e nada fora da pasta é tocado — verified by `test/project-files.test.ts`
15. [verified] o código de uma versão anterior é atualizado ao abrir, menos o alterado à mão — verified by `test/project-store.test.ts`

## Maturity

**MVP (committed):**

- Projeto Playwright em TypeScript, com um projeto aberto por vez.

**Future (aspirational, not committed):**

- Leitura de testes Playwright escritos fora do SentinelQA.

## Out of scope for this spec

- Versionamento do projeto, que é da capacidade versionamento.

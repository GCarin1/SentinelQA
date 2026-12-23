# Spec Delta — capability: versionamento

**Operation:** ADDED
**Target spec on apply:** `.doctrina/specs/versionamento/spec.md`

---

<!-- delta body below -->

# Spec — versionamento

**Capability:** versionamento
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC5
**Depends on:** projeto-de-testes
**Risk:** high
**Last updated:** 2026-12-22
**Version:** 0.1.0

## Purpose

Permite ao QA versionar o projeto de testes com o Git e entender de onde cada branch e cada teste vieram, sem usar o terminal.

## Requirements (EARS)

### Ubiquitous

- O sistema deve mostrar sempre a branch atual, a de origem, a que recebe as mudanças e quantas mudanças há a salvar, versões a enviar e versões a receber.
- O sistema deve descrever as mudanças por teste, tela, fluxo e dado, com antes e depois em Gherkin nos testes.
- O sistema deve usar o Git instalado e a autenticação dele, sem pedir, ler ou guardar senha ou token.

### Event-driven

- Quando o usuário salva uma versão, o sistema deve registrar só os itens escolhidos, com a mensagem que ele confirmou.
- Quando o usuário envia, o sistema deve publicar a branch atual e informar o resultado ou o motivo da recusa.
- Quando há versões a receber e a enviar, o sistema deve receber antes de enviar, na mesma ação, e parar se houver conflito.
- Quando o usuário fica com as duas versões de um teste ou fluxo em conflito, o sistema deve manter a recebida e transformar a dele em uma cópia com identidade própria.
- Quando o usuário liga o projeto a um repositório, o sistema deve listar o que será enviado antes de enviar e recusar um repositório que já tem conteúdo.
- Quando há novidades no repositório remoto, o sistema deve mostrar o que chegou antes de o usuário receber.
- Quando o usuário troca de branch com mudanças não salvas, o sistema deve oferecer salvar uma versão, levar as mudanças junto ou cancelar.
- Quando o usuário troca de branch, o sistema deve exibir os testes, telas, fluxos e resultados daquela branch.
- Quando receber mudanças gera conflito, o sistema deve mostrar as duas versões de cada item e concluir só depois de todas as escolhas.
- Quando o usuário cancela a resolução de um conflito, o sistema deve devolver o projeto ao estado anterior.
- Quando o usuário cria uma branch, o sistema deve registrar de qual ela nasceu.
- Quando a origem de uma branch não foi registrada, o sistema deve calculá-la pelo ancestral comum, marcá-la como provável e permitir a correção.
- Quando o usuário abre a linhagem de um teste, o sistema deve mostrar versões, autores, branches em que ele difere, o teste de que foi copiado, as regras que cobre e os bugs ligados.
- Quando o usuário restaura uma versão antiga de um teste, o sistema deve aplicá-la como uma mudança nova, sem apagar o histórico.
- Quando o usuário pede um pull request, o sistema deve abrir no navegador a comparação entre a branch atual e a que a recebe, enviando antes o que faltar.
- Quando o Git não está instalado, o sistema deve explicar para que serve e oferecer a instalação, com confirmação.

### Unwanted-behavior (must-not)

- O sistema não deve forçar envio, reescrever histórico nem apagar branch remota.
- O sistema não deve descartar mudança não salva sem confirmação e sem guardar uma cópia recuperável por 30 dias.
- O sistema não deve registrar em uma versão um arquivo com senha, token ou chave reconhecidos; deve apontar o arquivo e o motivo.
- O sistema não deve enviar nada sem uma ação do usuário.
- O sistema não deve abrir janela de login ao conferir novidades por conta própria.
- O sistema não deve trocar de branch nem receber mudanças durante um teste, uma gravação ou um agente.
- O sistema não deve incluir credenciais nas mensagens, nos registros nem no que envia à IA.

## Acceptance criteria

1. [verified] Branch atual, origem, destino e commits a enviar e a receber conferem com o repositório — verified by `test/git-read.test.ts`
2. [verified] Uma branch criada fora do aplicativo mostra a origem provável, e a correção do usuário permanece — verified by `test/git-read.test.ts`
3. [verified] Mudar um passo aparece como mudança daquele passo, com antes e depois — verified by `test/changes-text.test.ts`
4. [verified] Salvar uma versão registra só os itens escolhidos — verified by `test/git-write.test.ts`
5. [verified] Um envio recusado por haver novidades não força nada e pede para receber antes — verified by `test/git-write.test.ts`
6. [verified] Cancelar um conflito devolve os arquivos e a branch como estavam — verified by `test/git-write.test.ts`
7. [verified] Descartar uma mudança guarda uma cópia que pode ser restaurada — verified by `test/git-write.test.ts`
8. [verified] Um arquivo com um token reconhecido é recusado antes de virar versão — verified by `test/git-write.test.ts`
9. [verified] Trocar de branch troca os testes exibidos e protege o que não foi salvo — verified by `test/e2e-versions.test.ts`
10. [verified] Um conflito em um teste é resolvido pela interface, com a versão escolhida em cada item ou com as duas — verified by `test/e2e-versions.test.ts`
11. [verified] Sem Git instalado, a tela oferece a instalação e o restante do aplicativo continua funcionando — verified by `test/e2e-versions.test.ts`
12. [verified] A linhagem mostra qual branch nasceu de qual e onde o usuário está — verified by `test/e2e-lineage.test.ts`
13. [verified] A linhagem de um teste mostra versões, autor, cópia, regras e bugs, e restaurar cria uma mudança nova — verified by `test/e2e-lineage.test.ts`
14. [verified] Receber e enviar em uma ação recebe primeiro e para em um conflito sem enviar — verified by `test/git-write.test.ts`
15. [verified] A troca de branch é recusada enquanto um teste executa — verified by `test/e2e-versions.test.ts`
16. [verified] A conferência automática não pede login — verified by `test/git-write.test.ts`

## Maturity

**MVP (committed):**

- Git local e um remoto, com página de pull request no GitHub.

**Future (aspirational, not committed):**

- Estado do pull request dentro do aplicativo.

## Out of scope for this spec

- Rebase, submódulos, LFS e mais de um remoto.
- Misturar passos das duas versões de um mesmo teste em conflito.

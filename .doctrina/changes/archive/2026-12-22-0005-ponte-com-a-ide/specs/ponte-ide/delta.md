# Spec Delta — capability: ponte-ide

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/ponte-ide/spec.md`

<!--
For ADDED: include the full new spec body below. On apply, the body is
written verbatim to the target path.

For MODIFIED: prefer a fenced `ops` block — on apply the CLI executes it
against the target spec, all ops or none (ADR 0007). The verbs cover
headers, acceptance criteria, AND the EARS requirement bullets, so a
typical delta applies mechanically end to end, and the prose sections
(Purpose, Out of scope, Maturity) take append-section / replace-section.
A MODIFIED delta with no `ops` block prints a manual-merge pointer.

  ```ops
  set-header Implementation: verified — durable adapter (`src/db.ts`)
  bump-version minor
  set-criterion 1: verified
  append-criterion [verified] new signal — verified by `test/x.test.ts`
  append-criterion [unverified] a signal no test proves yet
  append-requirement event: When <trigger>, the system shall <action>.
  replace-requirement ubiquitous 2: The system shall <action>.
  extend-requirement ubiquitous 3: `/v1/export`
  replace-criterion 3: [unverified] the signal, reworded in place
  append-section Out of scope: - refunds to a card
  replace-section Purpose: Takes payments and refunds them.
  ```

Requirement sections: ubiquitous | event | state | unwanted | optional.
To take one out: `remove-requirement <section> <n>` / `remove-criterion <n>`
(the criteria after it renumber; write removals highest number first).
append-* ops resolve numbering/position at APPLY time, so several open
changes appending to the same spec never collide on numbers — order of
application decides.

For REMOVED: the body may be empty; on apply, the target spec file is
deleted and the capability is recorded in the change archive only.
-->

---

<!-- delta body below -->

```ops
set-header Implementation: partial — provado com cliente MCP e Claude Code; falta uso no Cursor e no VS Code reais
bump-version minor
set-criterion 3: verified
cite-criterion 3: test/e2e-ide.test.ts
set-criterion 4: verified
cite-criterion 4: test/ide.test.ts
append-requirement event: Quando a IDE abre um navegador, o sistema deve mostrá-lo entre os agentes e permitir que o usuário oriente ou interrompa.
append-requirement event: Quando a IDE se desconecta com uma tarefa em andamento, o sistema deve devolver a tarefa à fila e fechar o navegador dela.
append-requirement unwanted: O sistema não deve alterar a configuração de uma IDE quando não consegue interpretar o arquivo.
append-requirement unwanted: O sistema não deve aceitar no canal local quem não apresenta o segredo da execução atual.
append-criterion [verified] O servidor iniciado pela configuração gravada abre o sistema, salva um teste e o reexecuta — verified by `test/e2e-ide.test.ts`
append-criterion [verified] O navegador da IDE pode ser interrompido no aplicativo, e a tarefa volta para a fila quando a IDE fecha — verified by `test/e2e-ide.test.ts`
append-criterion [verified] Um arquivo com comentários ou formato desconhecido fica como estava — verified by `test/ide.test.ts`
append-criterion [verified] O canal local recusa quem não tem o segredo — verified by `test/ide.test.ts`
```

# Spec Delta — capability: testes

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/testes/spec.md`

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
append-requirement ubiquitous: O sistema deve permitir que o usuário dê uma cor a cada ambiente e mostrá-la, com o nome dele, no Navegador, em Testes e no agente.
append-requirement ubiquitous: O sistema deve permitir que o usuário defina metas de aprovação e de testes instáveis e compará-las com o resultado na Observabilidade.
append-requirement ubiquitous: O sistema deve permitir que o usuário escolha o idioma das palavras-chave do Gherkin, as etiquetas de um teste novo e a regra do nome.
append-requirement state: Enquanto um teste está em execução, o sistema deve mostrar o ambiente com que ele começou.
append-requirement event: Quando o usuário troca o idioma com um projeto aberto, o sistema deve pedir confirmação antes de regravar os arquivos.
append-requirement unwanted: O sistema não deve arredondar um resultado para cima ao compará-lo com a meta.
append-requirement unwanted: O sistema não deve criar arquivos em um projeto que não usa essas opções.
append-criterion [verified] A cor aparece com o nome do ambiente no Navegador, em Testes e no agente — verified by `test/e2e-project-style.test.ts`
append-criterion [verified] A meta compara o valor real e leva aos testes instáveis — verified by `test/e2e-project-style.test.ts`
append-criterion [verified] Trocar o idioma pergunta antes, muda só as palavras-chave e pode ser desfeito — verified by `test/project-style.test.ts`
append-criterion [verified] As opções vão com a pasta e sobrevivem à junção de versões — verified by `test/project-style.test.ts`
bump-version minor
```

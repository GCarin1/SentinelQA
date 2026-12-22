# Spec Delta — capability: captura-de-bugs

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/captura-de-bugs/spec.md`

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
replace-requirement ubiquitous 4: O sistema deve mostrar os bugs em uma lista com miniatura da captura ou método e status da API e permitir agrupá-los por execução, página, severidade ou data.
replace-requirement event 12: Quando o usuário abre um bug novo ou marca os novos como vistos, o sistema deve considerá-los vistos.
append-requirement event: Quando o usuário abre um bug da lista, o sistema deve exibir o detalhe para leitura ao lado dela e devolver a largura à lista quando ele é fechado.
append-requirement event: Quando o usuário seleciona bugs, o sistema deve permitir mudar o status e a severidade, exportar e excluir todos juntos.
append-requirement event: Quando o agente relata um defeito em um elemento da tela, o sistema deve guardar a página com o elemento contornado e a imagem só dele.
append-requirement unwanted: O sistema não deve mostrar na lista de bugs os parâmetros do endereço da página ou da API.
replace-criterion 18: [verified] O número de bugs novos aparece na barra lateral e diminui quando cada um é aberto — verified by `test/e2e-bugs.test.ts`
append-criterion [verified] Um bug de tela relatado pelo agente traz a página e a imagem do elemento, e um de API traz a chamada — verified by `test/e2e-bugs.test.ts`
append-criterion [verified] A lista mostra a miniatura do bug de tela e o método e status do bug de API, sem os parâmetros do endereço — verified by `test/e2e-bugs.test.ts`
append-criterion [verified] Mudar o status de vários bugs de uma vez muda só os selecionados — verified by `test/bug-list.test.ts`
append-criterion [verified] Fechar o detalhe devolve a largura à lista e o foco à linha — verified by `test/e2e-bugs.test.ts`
bump-version minor
```

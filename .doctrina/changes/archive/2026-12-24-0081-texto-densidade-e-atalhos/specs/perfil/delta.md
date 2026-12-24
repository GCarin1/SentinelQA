# Spec Delta — capability: perfil

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/perfil/spec.md`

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
append-requirement ubiquitous: O sistema deve permitir que o usuário escolha o tamanho do texto e a densidade das listas.
append-requirement ubiquitous: O sistema deve permitir que o usuário veja e troque as teclas de atalho e volte às de fábrica.
append-requirement event: Quando a janela não comporta o tamanho de texto escolhido, o sistema deve usar o maior que cabe.
append-requirement event: Quando o usuário escolhe uma tecla que já está em uso, o sistema deve dizer por quem e pedir confirmação antes de trocar.
append-requirement unwanted: O sistema não deve aceitar como atalho uma tecla reservada ao sistema ou à escrita.
append-requirement unwanted: O sistema não deve mudar o tamanho do site testado nem gravar um atalho do aplicativo como passo.
append-criterion [verified] O site fica no lugar e no tamanho dele em cada tamanho de texto, e o clique acerta — verified by `test/e2e-comfort.test.ts`
append-criterion [verified] Trocar uma tecla recusa a reservada, avisa do conflito, vale na hora e volta ao padrão — verified by `test/e2e-comfort.test.ts`
append-criterion [verified] Uma tecla inválida, repetida ou de uma ação que não existe é ignorada — verified by `test/shortcuts.test.ts`
bump-version minor
```

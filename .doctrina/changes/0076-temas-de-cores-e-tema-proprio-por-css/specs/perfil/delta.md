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
append-requirement event: Quando o usuário escolhe um tema, o sistema deve mudar as cores do aplicativo na hora e abrir com elas na próxima vez.
append-requirement event: Quando o usuário edita um tema próprio, o sistema deve mostrar o resultado antes de salvar e avisar sobre texto com pouco contraste.
append-requirement event: Quando o usuário usa Ctrl+Alt+0, o sistema deve voltar ao tema Grafite, mesmo com a tela escondida por um CSS.
append-requirement state: Enquanto o tema acompanha o computador, o sistema deve trocar entre claro e escuro junto com ele.
append-requirement unwanted: O sistema não deve buscar na internet nada que o CSS de um tema peça, nem mudar as cores do site testado.
append-criterion [verified] Todo tema pronto tem texto com contraste mínimo de 4,5 para 1 em todas as superfícies — verified by `test/themes.test.ts`
append-criterion [verified] O tema muda na hora, vale na próxima abertura e acompanha o modo do computador — verified by `test/e2e-themes.test.ts`
append-criterion [verified] Um tema próprio nasce pelas cores ou por CSS, avisa sobre texto ilegível e só é guardado ao salvar — verified by `test/e2e-themes.test.ts`
append-criterion [verified] Um CSS que esconde tudo tem saída pelo teclado — verified by `test/e2e-themes.test.ts`
append-criterion [verified] Os temas próprios vão no arquivo de perfil e somam aos do destino — verified by `test/profile.test.ts`
bump-version minor
```

# Spec Delta — capability: distribuicao

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/distribuicao/spec.md`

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
replace-requirement ubiquitous 1: O sistema deve publicar instaladores para Windows 10 ou mais recente e para macOS 13 ou mais recente, em Apple Silicon e Intel.
append-requirement event: Quando o usuário executa o comando de instalação no Terminal do Mac, o sistema deve baixar a versão do canal escolhido, conferir o SHA256 e instalar sem administrador.
append-requirement event: Quando a versão nova é aplicada no Mac, o sistema deve trocar o aplicativo só depois de ele fechar e voltar à versão anterior se a troca falhar.
append-requirement unwanted: O sistema não deve oferecer uma versão que não tem instalador para o sistema e o processador do usuário.
append-requirement unwanted: O sistema não deve instalar no Mac um download cujo SHA256 não confere com o publicado.
append-criterion [verified] A troca no Mac espera o aplicativo fechar, recusa um download adulterado e desfaz uma troca que falhou — verified by `test/mac-update.test.ts`
append-criterion [verified] O comando do Terminal escolhe a versão mais nova do canal e recusa um download adulterado — verified by `test/mac.test.ts`
append-criterion [verified] Cada sistema e processador só recebe uma versão que tem o instalador dele — verified by `test/updates.test.ts`
append-criterion [unverified] O aplicativo instala e abre em um Mac com Apple Silicon e em um com Intel antes de cada publicação.
replace-section Maturity: **MVP (committed):**\n\n- Release automática por branch e atualização pelo aplicativo, no Windows e no Mac.\n\n**Future (aspirational, not committed):**\n\n- Linux e instalador assinado.
bump-version minor
```

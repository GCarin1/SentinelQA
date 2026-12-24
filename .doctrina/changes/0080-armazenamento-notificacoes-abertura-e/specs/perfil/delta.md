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
append-requirement ubiquitous: O sistema deve mostrar o espaço usado por vídeos, telas de falha e histórico e permitir que o usuário apague cada um.
append-requirement ubiquitous: O sistema deve permitir que o usuário escolha quais avisos do sistema recebe, com ou sem som.
append-requirement ubiquitous: O sistema deve permitir que o usuário escolha a página inicial, se o último projeto reabre e se o aplicativo abre com o computador.
append-requirement ubiquitous: O sistema deve mostrar o texto exato do diagnóstico antes de salvá-lo em um arquivo.
append-requirement event: Quando o usuário liga a limpeza automática, o sistema deve dizer o que será apagado e pedir confirmação.
append-requirement event: Quando o usuário clica em um aviso, o sistema deve abrir o que ele cita sem descartar o que não foi salvo.
append-requirement unwanted: O sistema não deve apagar arquivos fora da pasta de falhas dele, também quando ela foi trocada por um atalho.
append-requirement unwanted: O sistema não deve incluir no diagnóstico nomes, endereços, textos ou caminhos da pessoa, nem enviá-lo a um servidor.
append-requirement unwanted: O sistema não deve mostrar em um aviso o que a IA escreveu nem um dado sensível.
append-criterion [verified] A limpeza só tira o que promete, respeita o prazo e mantém o gasto do mês — verified by `test/storage.test.ts`
append-criterion [verified] O teste limpo diz o que houve, e cancelar o prazo não apaga nada — verified by `test/e2e-aplicativo.test.ts`
append-criterion [verified] Cada opção desliga o seu aviso, e nenhum mostra dado sensível — verified by `test/notices.test.ts`
append-criterion [verified] O aplicativo abre na página escolhida, e o projeto só reabre quando está marcado — verified by `test/e2e-aplicativo.test.ts`
append-criterion [verified] Nada do que a pessoa escreveu chega ao diagnóstico, e a tela mostra o texto que é salvo — verified by `test/diagnostic.test.ts`
bump-version minor
```

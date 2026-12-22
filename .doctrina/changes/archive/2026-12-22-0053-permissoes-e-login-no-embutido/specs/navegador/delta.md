# Spec Delta — capability: navegador

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/navegador/spec.md`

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
append-requirement event: Quando o site do navegador embutido pede localização, câmera, microfone, notificações ou outro recurso conhecido, o sistema deve perguntar à pessoa e valer a resposta para aquele site até o aplicativo fechar.
append-requirement event: Quando o servidor pede um certificado, o sistema deve mostrar os disponíveis e enviar só o que a pessoa escolher.
append-requirement event: Quando o site abre uma janela própria de login, o sistema deve abri-la com a sessão do site e com o endereço no título.
append-requirement unwanted: O sistema não deve fazer perguntas do site enquanto um agente ou um teste conduz o navegador embutido.
append-criterion [verified] A permissão é pedida uma vez por site, com bloquear como escolha padrão — verified by `test/e2e-consent.test.ts`
append-criterion [verified] O certificado escolhido vale para o mesmo servidor, e recusar não envia nenhum — verified by `test/e2e-consent.test.ts`
append-criterion [verified] A janela de login devolve o resultado à página que a abriu e não alcança a ponte do aplicativo — verified by `test/e2e-consent.test.ts`
append-criterion [verified] Com o agente conduzindo, o site recebe a recusa sem pergunta — verified by `test/e2e-consent.test.ts`
bump-version minor
```

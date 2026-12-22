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
append-requirement event: Quando o usuário cria um teste a partir de uma requisição, o sistema deve gerar um passo de API com método, endereço, cabeçalhos, corpo e status, e guardar as credenciais fora do Gherkin.
append-requirement event: Quando um passo de API declara campos do JSON, o sistema deve conferir cada um na resposta e informar o valor recebido quando ele difere.
append-requirement event: Quando um teste tem um passo de simulação, o sistema deve aplicá-la às chamadas da página até o passo que a encerra ou o fim do cenário.
append-requirement event: Quando um teste compara a tela, o sistema deve falhar se a mudança em relação à imagem aprovada passar do limite e exibir a aprovada, a atual e a diferença.
append-requirement event: Quando o usuário aprova a tela atual, o sistema deve usá-la como referência para o mesmo teste, navegador e viewport.
append-requirement event: Quando o usuário filtra os testes por resultado ou etiqueta, o sistema deve exibir e executar em grupo só os que atendem ao filtro.
append-requirement unwanted: O sistema não deve aplicar a um teste a simulação que o usuário ligou no navegador.
append-requirement unwanted: O sistema não deve aprovar uma tela sem o pedido do usuário.
append-criterion [verified] Um teste criado de uma requisição repete a chamada com as credenciais e não as mostra — verified by `test/e2e-api.test.ts`
append-criterion [verified] Um campo do JSON diferente do esperado falha com o valor recebido — verified by `test/e2e-api.test.ts`
append-criterion [verified] Um teste com simulação dá o mesmo resultado no embutido e no Chrome, e a simulação do usuário volta depois — verified by `test/e2e-api.test.ts`
append-criterion [verified] A tela sem mudança passa e a tela alterada falha, no embutido e no Chrome, sem contar o elemento ignorado — verified by `test/e2e-quality.test.ts`
append-criterion [verified] Etiquetas e resultado filtram a lista, e o agendamento aceita uma etiqueta — verified by `test/e2e-quality.test.ts`
bump-version minor
```

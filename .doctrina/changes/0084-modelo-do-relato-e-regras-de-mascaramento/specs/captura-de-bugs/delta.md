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
append-requirement ubiquitous: O sistema deve permitir que o usuário defina um modelo de relato com a severidade inicial, as seções obrigatórias e o começo do título.
append-requirement ubiquitous: O sistema deve permitir que o usuário informe outros nomes de campo a mascarar e mostrar o efeito em um texto de teste antes de salvar.
append-requirement event: Quando um relato novo é aberto, o sistema deve preencher a severidade e o começo do título pelo modelo, sem repetir o que o título já tem.
append-requirement event: Quando o usuário salva um relato novo sem uma seção obrigatória, o sistema deve recusar, dizer o que falta e manter o que foi escrito.
append-requirement event: Quando a IA cria um bug sem uma seção obrigatória a pedido do usuário, o sistema deve manter o texto no formulário para ser completado, sem salvar.
append-requirement event: Quando o agente ou a IDE relata um bug sem uma seção obrigatória, o sistema deve salvar o bug e indicar o que falta.
append-requirement state: Enquanto o mascaramento está ativo, o sistema deve ocultar também o valor dos campos informados pelo usuário, sem diferenciar maiúsculas, acentos, traços e espaços.
append-requirement state: Enquanto o mascaramento está ativo, o sistema deve ocultar números de cartão de 13 a 19 dígitos com dígito verificador válido, também sem espaços, e celulares brasileiros com DDD.
append-requirement unwanted: O sistema não deve trocar os campos mascarados deste computador ao importar um perfil, só acrescentar os que faltam.
append-requirement unwanted: O sistema não deve alterar bugs já salvos quando o modelo muda.
append-criterion [verified] O modelo preenche severidade e título, e o relato incompleto é recusado sem perder o texto — verified by `test/e2e-bug-template.test.ts`
append-criterion [verified] Criar com IA incompleto não salva, e o bug do agente e da IDE é salvo com a indicação do que falta — verified by `test/e2e-bug-template.test.ts`
append-criterion [verified] Os campos informados são cobertos em JSON, formulário, XML, endereço, cabeçalho e texto livre, no pedido à IA, na exportação e na ponte da IDE — verified by `test/mask-fields.test.ts`
append-criterion [verified] Cartão sem espaços e celular com DDD são cobertos, e um número de pedido com o mesmo tamanho continua legível — verified by `test/mask-fields.test.ts`
append-criterion [verified] O texto de teste usa a mesma função do envio, e importar um perfil só acrescenta campos — verified by `test/mask-fields.test.ts`
bump-version minor
```

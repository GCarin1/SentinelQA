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
append-requirement event: Quando o usuário filtra as requisições por tipo, endereço, método, status, domínio ou duração, o sistema deve exibir só as que atendem a todos os filtros e quantas são do total.
append-requirement event: Quando o usuário filtra o console por tipo ou texto, o sistema deve exibir só as mensagens que atendem ao filtro.
append-requirement event: Quando o usuário abre uma requisição, o sistema deve exibir os cabeçalhos enviados e recebidos, o corpo e a resposta, com o JSON formatado.
append-requirement event: Quando o usuário copia uma requisição como cURL ou exporta a lista em HAR, o sistema deve aplicar o mascaramento quando ele está ligado.
append-requirement event: Quando o usuário simula a resposta de uma API, o sistema deve entregar à página a resposta, a demora ou a falha escolhida e marcar a chamada como simulada.
append-requirement event: Quando o usuário verifica a acessibilidade da página, o sistema deve listar os problemas por gravidade e permitir abrir um bug a partir de um elemento.
append-requirement state: Enquanto houver uma simulação ligada, o sistema deve exibi-la acima do site com a opção de voltar às respostas reais.
append-requirement unwanted: O sistema não deve criar um teste a partir de uma resposta simulada.
append-criterion [verified] Os filtros de requisições combinam e lembram a última escolha — verified by `test/e2e-api.test.ts`
append-criterion [verified] O cURL e o HAR saem sem senhas, tokens e dados pessoais com o mascaramento ligado — verified by `test/e2e-api.test.ts`
append-criterion [verified] Erro 500, lista vazia e volta às respostas reais aparecem na página — verified by `test/e2e-api.test.ts`
append-criterion [verified] Uma chamada simulada para outro servidor chega à página — verified by `test/e2e-api.test.ts`
append-criterion [verified] O console filtra por tipo e por texto sem diferenciar acentos — verified by `test/e2e-api.test.ts`
append-criterion [verified] Um problema de acessibilidade vira bug com o elemento, a captura e o que corrigir — verified by `test/e2e-quality.test.ts`
bump-version minor
```

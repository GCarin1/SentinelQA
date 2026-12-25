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
append-requirement event: Quando o usuário liga a marcação de vários bugs, o sistema deve guardar em uma lista cada elemento clicado, com captura e dados técnicos, sem abrir o formulário e sem acionar o site.
append-requirement event: Quando o usuário termina de escrever um relato novo, o sistema deve permitir colocá-lo na lista em vez de salvá-lo.
append-requirement event: Quando o usuário cria um bug por item da lista, o sistema deve salvar todos ou nenhum e dizer qual item ainda não pode ser salvo e por quê.
append-requirement event: Quando o usuário cria um bug só com os itens da lista, o sistema deve salvar um bug com todos eles, cada um com texto, capturas e dados técnicos próprios.
append-requirement event: Quando o usuário junta bugs existentes, o sistema deve pedir confirmação, manter o bug principal escolhido por ele e reunir nele os relatos, as capturas e os itens criados em outras ferramentas dos outros, que saem da lista.
append-requirement event: Quando o usuário separa um item de um bug, o sistema deve transformá-lo em um bug próprio com tudo o que era dele.
append-requirement event: Quando um bug com vários itens é exportado, enviado ou organizado pela IA, o sistema deve incluir todos os itens.
append-requirement state: Enquanto há itens na lista, o sistema deve mantê-los mesmo depois de fechar o aplicativo, até o usuário salvar ou descartar.
append-requirement unwanted: O sistema não deve juntar, separar nem descartar itens sem a ação do usuário.
append-requirement unwanted: O sistema não deve apagar um bug que está sendo juntado antes de o principal estar salvo com os dados e as capturas dele.
append-criterion [verified] marcar três elementos e criar bugs separados gera três bugs, cada um com a própria captura — verified by `test/e2e-bug-collection.test.ts`
append-criterion [verified] a mesma lista vira um bug só com três itens, e a lista volta depois de reabrir o aplicativo — verified by `test/e2e-bug-collection.test.ts`
append-criterion [verified] juntar e depois separar devolve o texto, as capturas e os dados técnicos de cada bug — verified by `test/bug-merge.test.ts`
append-criterion [verified] uma falha ao gravar no meio da junção não perde bug nem captura — verified by `test/bug-merge.test.ts`
append-criterion [verified] o mascaramento e a cobertura de imagem valem para todos os itens na exportação, no pedido à IA e no perfil — verified by `test/bug-merge.test.ts`
append-requirement event: Quando o usuário salva um relato parecido com um bug ainda aberto, o sistema deve mostrar o existente e permitir salvar assim mesmo, abri-lo ou juntar o relato nele.
append-requirement event: Quando o usuário fecha um relato em que escreveu algo, o sistema deve perguntar antes de descartá-lo.
append-requirement unwanted: O sistema não deve enviar os bugs a uma IA para procurar parecidos nem impedir que o usuário salve.
append-criterion [verified] a mesma chamada com falha e o mesmo elemento avisam do bug aberto, e um bug validado ou de outro assunto não avisa — verified by `test/bug-similar.test.ts`
append-criterion [verified] fechar um relato escrito pergunta, e um relato sem mudança fecha direto — verified by `test/e2e-bug-collection.test.ts`
bump-version minor
```

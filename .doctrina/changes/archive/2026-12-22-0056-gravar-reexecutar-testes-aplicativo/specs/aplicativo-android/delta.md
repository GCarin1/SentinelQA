# Spec Delta — capability: aplicativo-android

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/aplicativo-android/spec.md`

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
append-requirement event: Quando a pessoa grava no aplicativo, o sistema deve abri-lo do começo e transformar cada toque, toque longo, texto e verificação em um passo, sem IA.
append-requirement event: Quando a pessoa rola a tela durante a gravação e usa um elemento em seguida, o sistema deve gravar a rolagem até esse elemento.
append-requirement event: Quando o toque gravado não tem um elemento que o identifique, o sistema deve gravar a posição e avisar que ela pode falhar em outro aparelho.
append-requirement event: Quando um teste de aplicativo é executado, o sistema deve abrir o aplicativo do começo no aparelho conectado e repetir os passos sem chamar um modelo.
append-requirement event: Quando o aplicativo fecha sozinho ou para de responder durante um passo, o sistema deve dizer isso no motivo da falha.
append-requirement event: Quando não há aparelho para os testes de aplicativo de um grupo, o sistema deve informar quantos não foram executados, sem contá-los como falha.
append-requirement unwanted: O sistema não deve limpar os dados do aplicativo antes de um teste ou de uma gravação sem que a pessoa ligue essa opção.
append-requirement unwanted: O sistema não deve aceitar toques da pessoa na imagem do celular enquanto um teste o usa.
append-requirement unwanted: O sistema não deve mostrar, nos passos gravados, a senha digitada em um campo de senha.
append-criterion [verified] A gravação vira um teste em Gherkin que passa ao ser executado sem IA — verified by `test/e2e-android-tests.test.ts`
append-criterion [verified] O passo acha o elemento pelo identificador, pela descrição, pelo texto ou pela dica, e rola a tela até ele quando preciso — verified by `test/android-driver.test.ts`
append-criterion [verified] Um toque sem elemento é gravado pela posição, com aviso — verified by `test/android-driver.test.ts`, `test/e2e-android-tests.test.ts`
append-criterion [verified] O fechamento do aplicativo aparece como motivo da falha do passo — verified by `test/android-driver.test.ts`
append-criterion [verified] Sem aparelho, o grupo informa os testes de aplicativo que não rodaram e executa os outros — verified by `test/e2e-android-tests.test.ts`
append-criterion [verified] Os dados do aplicativo só são limpos com a opção ligada — verified by `test/e2e-android-tests.test.ts`
append-criterion [verified] A senha gravada não aparece nos passos e fica fora da exportação — verified by `test/e2e-android-tests.test.ts`
bump-version minor
```

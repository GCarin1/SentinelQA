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
append-requirement event: Quando o usuário relata um bug da tela do aplicativo Android, o sistema deve preencher o relato com a captura, o aplicativo, a versão, a tela, o aparelho e a versão do Android.
append-requirement event: Quando o usuário relata um bug a partir de um elemento inspecionado, o sistema deve usar a imagem parada da inspeção e incluir a imagem do elemento, o localizador, a posição e o tamanho.
append-requirement event: Quando o aplicativo em teste fechou por um erro, o sistema deve incluir no relato o registro desse fechamento.
append-requirement event: Quando o agente relata um defeito em um aplicativo, o sistema deve criar o bug com a tela, os dados do aparelho e os passos do cenário até ali.
append-requirement unwanted: O sistema não deve guardar no bug a tela, os elementos ou o registro de outro aplicativo do celular.
append-requirement unwanted: O sistema não deve incluir nos passos nem nos dados técnicos do relato o que foi digitado em um campo de senha do aplicativo.
append-requirement unwanted: O sistema não deve enviar à IA a captura da tela do celular.
append-criterion [verified] O relato da tela e o do elemento inspecionado abrem com captura, aplicativo, versão, tela, aparelho e localizador, e só a confirmação salva o bug — verified by `test/e2e-app-bug.test.ts`
append-criterion [verified] A captura do bug tem a resolução do celular, e a do elemento tem o tamanho dele — verified by `test/e2e-app-bug.test.ts`
append-criterion [verified] Com outro aplicativo na frente, o relato sai sem imagem e sem elementos, com o motivo — verified by `test/app-bug.test.ts`, `test/e2e-app-bug.test.ts`
append-criterion [verified] Uma tela protegida contra captura gera o relato sem imagem, com o motivo — verified by `test/e2e-app-bug.test.ts`
append-criterion [verified] O registro do fechamento traz só o aplicativo em teste e cabe no limite de tamanho — verified by `test/app-bug.test.ts`
append-criterion [verified] Com o mascaramento ativo, nenhum segredo dos passos, do elemento ou do registro aparece na exportação, no pedido à IA nem no perfil — verified by `test/app-bug.test.ts`
append-criterion [verified] Um teste de aplicativo que falhou abre o relato com a tela, os passos e o aparelho, sem a senha usada — verified by `test/e2e-app-bug.test.ts`
append-criterion [verified] A área coberta na captura do celular sai opaca no arquivo salvo e na exportação — verified by `test/e2e-app-bug.test.ts`
append-criterion [verified] O reteste abre o aplicativo sem limpar os dados e avisa quando a versão mudou — verified by `test/e2e-app-bug.test.ts`
append-criterion [verified] Bugs de navegador continuam com o mesmo texto na exportação e no pedido à IA — verified by `test/app-bug.test.ts`
replace-requirement event 10: Quando o usuário pede para retestar um bug sem teste ligado, o sistema deve abrir no navegador a página em que ele foi relatado ou, em um bug de aplicativo, abrir o aplicativo no celular conectado sem limpar os dados e informar quando a versão instalada é outra.
bump-version minor
```

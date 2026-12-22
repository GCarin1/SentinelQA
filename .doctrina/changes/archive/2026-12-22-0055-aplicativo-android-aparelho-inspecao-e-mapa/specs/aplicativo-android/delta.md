# Spec Delta — capability: aplicativo-android

**Operation:** ADDED
**Target spec on apply:** `.doctrina/specs/aplicativo-android/spec.md`

<!-- A NEW capability, built by `doctrina change delta` (change 0378): the body below is the whole spec the close writes. Add to it with `doctrina change delta 0055-aplicativo-android-aparelho-inspecao-e-mapa aplicativo-android --requirement … --criterion …`. -->

---

# Spec — aplicativo-android

**Capability:** aplicativo-android
**Status:** active
**Implementation:** verified — e2e com celular simulado e uso em emulador Android 9; faltam celulares reais e Windows
**Realizes:** SC7
**Last updated:** 2026-12-22
**Version:** 0.1.0
**Source:** src/main/android/**, src/shared/android.ts, src/renderer/src/AppPage.tsx

<!--
Two independent axes — keep them honest:
  Status         — the document:   draft -> active -> deprecated
  Implementation — the capability: planned -> partial -> implemented -> verified
Flip Status to "active" only once this spec reflects intended truth.
Advance Implementation as code lands; "verified" means a test proves it
(cite the test per acceptance criterion — see `doctrina coverage`).
An "active" spec left at "planned" is an inventory claim with nothing
behind it, and `doctrina validate` warns. To record a deliberate gap and
silence the warning, add a note after the value, e.g.
"**Implementation:** planned — backend deferred to Q3, see ADR 0007".

Realizes ties this capability to product intent (`doctrina trace`;
ADR 0006). Tag product.md success-criteria bullets with an anchor —
"- [SC1] ..." — and list the ones this spec delivers above. An "active"
spec with no Realizes: header warns under `doctrina validate`; if the
capability genuinely maps to no product anchor (internal tooling), keep
the header and write "n/a — <why>" to record that on purpose. Need a NEW
anchor for intent born after the intake? `doctrina intent add "<text>"`.

Optional: declare the sibling capabilities this spec builds on with a
machine-readable header — "**Depends on:** defects, decisions". It feeds
`doctrina why` (the dependency graph), `doctrina context <cap>` (the
dependencies join the read pack), and `doctrina review` (dependents of a
touched capability are flagged). Citing them only in prose keeps every
tool blind to the link.

Optional, for a capability that owns code: "**Source:** src/billing/**,
api/billing.ts" — the files it owns (ADR 0027). `doctrina review` reads it
to tell whether the spec kept up with the code; `intake --from-code` asks
for it. A repository with no code leaves it out.
-->

## Purpose

<!-- One paragraph: what this capability does and why it exists. -->

Página onde o QA usa um aplicativo Android em um celular ou emulador, inspeciona os elementos e recebe o mapa das telas enquanto navega.

## Requirements (EARS)

<!--
Easy Approach to Requirements Syntax. Use one of the five forms per item:

- Ubiquitous:           The system shall <action>.
- Event-driven:         When <trigger>, the system shall <action>.
- State-driven:         While <state>, the system shall <action>.
- Unwanted-behavior:    The system shall not <action> [when <trigger>].
- Optional:             Where <feature available>, the system may <action>.

In Portuguese the same five forms pass `doctrina validate`:
"O sistema deve …", "Quando …, o sistema deve …", "Enquanto …, o sistema
deve …", "O sistema não deve …", "Onde …, o sistema pode …".
-->

### Ubiquitous

- O sistema deve mostrar a tela de um celular ou emulador Android conectado e levar a ele os toques, a rolagem e o texto digitado.
- O sistema deve apontar, para cada elemento, o localizador mais estável, e avisar quando ele depende só da posição.

### Event-driven

- Quando a ferramenta do Android não existe no computador, o sistema deve oferecer o download da versão oficial, conferida antes do uso.
- Quando um celular é ligado, o sistema deve orientar a autorização e conectar sem outro pedido da pessoa.
- Quando a pessoa escolhe um APK, o sistema deve instalá-lo e abrir o aplicativo, e perguntar antes de desinstalar uma versão incompatível.
- Quando a pessoa inspeciona, o sistema deve parar a imagem e mostrar identificador, descrição, texto, classe, XPath, posição e tamanho do elemento escolhido.
- Quando a pessoa navega com o mapa ligado, o sistema deve guardar cada tela nova com a imagem e os elementos, feita a navegação no SentinelQA ou no próprio celular.
- Quando a pessoa escolhe uma pasta para o mapa, o sistema deve gravar nela as imagens, um resumo em Markdown, uma planilha, um JSON e os localizadores em Python, e atualizá-la a cada tela nova.
- Quando a conexão cai durante o mapa, o sistema deve retomar o mesmo mapa assim que o celular volta.
- Quando a pessoa sai da página por um minuto sem um mapa em andamento, ou fecha o aplicativo, o sistema deve encerrar o auxiliar no celular.

### State-driven

### Unwanted-behavior (must-not)

- O sistema não deve guardar no mapa o que foi digitado em campos, nem telas de outros aplicativos.
- O sistema não deve encerrar um serviço adb que ele não abriu.

### Optional

### Pipeline

<!--
OPTIONAL, and only for capabilities with an ORDER. The five EARS forms
state each requirement independently and truthfully, and say nothing about
sequence: "when the run finishes, append a summary" and "when the analysis
completes, publish the dashboard" both pass every gate, and neither says
the dashboard needs the analysis to have run first. The result ships green
and one run stale.

Declare the order and the artifact each step hands on. `doctrina validate`
then enforces the one invariant a numbered list cannot: a step may only
require what an EARLIER step produced.

  1. run-suite — produces `reports/results.json`
  2. analyse — requires `reports/results.json`, produces `reports/analysis.md`
  3. publish — requires `reports/analysis.md`

Mark inputs that come from outside the pipeline `(external)`. Delete this
section when the capability has no ordering.
-->

## Acceptance criteria

<!--
Concrete, observable signals that the capability is correctly implemented.
Each criterion is also a claim that must be proven. Until a test or check
proves it, write it [unverified] with NO citation — that is the honest
state, and `doctrina coverage` reports it as debt. Once the proof exists,
add " — verified by `<the test file>`" and mark it [verified]; when reading
a file is the proof, [inspected]; when a person's QA run is the proof,
[manual] citing a manual check of verify.json (`verify:<check>`), counted
once it is signed off (`doctrina verify --signoff "<check>=<note>"`). Never cite a placeholder ("a definir",
"pendente", a path that does not exist): it looks like coverage and proves nothing.
-->

1. [verified] A página orienta a conectar e autorizar, e conecta sozinha — verified by `test/e2e-android.test.ts`
2. [verified] Um arquivo de ferramenta diferente do oficial é descartado — verified by `test/android.test.ts`
3. [verified] O APK é instalado e aberto, e a desinstalação de uma versão incompatível exige confirmação — verified by `test/e2e-android.test.ts`
4. [verified] Toque, toque longo, rolagem e texto com acentos chegam ao celular na posição certa — verified by `test/e2e-android.test.ts`
5. [verified] A inspeção mostra e copia os dados do elemento, com mouse e teclado, sem tocar no aplicativo — verified by `test/e2e-android.test.ts`
6. [verified] O localizador preferido é o identificador, depois a descrição e o texto únicos, e o de posição é marcado como frágil — verified by `test/android.test.ts`
7. [verified] Cada tela nova entra na lista e na pasta durante a navegação, sem repetir a tela ao voltar nem ao rolar — verified by `test/e2e-android.test.ts`, `test/android.test.ts`
8. [verified] O texto digitado e outros aplicativos ficam fora do mapa — verified by `test/e2e-android.test.ts`, `test/android.test.ts`
9. [verified] O mapa é retomado quando o cabo volta — verified by `test/e2e-android.test.ts`
10. [verified] Fechar o aplicativo encerra o auxiliar no celular — verified by `test/e2e-android.test.ts`

## Maturity

<!--
The line between an MVP and a product wishlist. List under MVP only what
this capability COMMITS to now. Anything aspirational goes under Future and
is explicitly NOT accepted scope — do not write Future items in EARS as if
they were already built (no WebGPU/multi-cloud/"50k entities at 30fps"
smuggled in as committed requirements).
-->

**MVP (committed):**

-

**Future (aspirational, not committed):**

-

## Out of scope for this spec

-

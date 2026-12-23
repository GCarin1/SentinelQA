# Spec Delta — capability: apis-do-aplicativo

**Operation:** ADDED
**Target spec on apply:** `.doctrina/specs/apis-do-aplicativo/spec.md`

<!-- A NEW capability, built by `doctrina change delta` (change 0378): the body below is the whole spec the close writes. Add to it with `doctrina change delta 0060-chamadas-de-api-do-aplicativo apis-do-aplicativo --requirement … --criterion …`. -->

---

# Spec — apis-do-aplicativo

**Capability:** apis-do-aplicativo
**Status:** active
**Implementation:** verified — e2e em Linux com celular simulado e emulador; falta uso em Windows
**Realizes:** SC1, SC7
**Depends on:** aplicativo-android, captura-de-bugs
**Risk:** high
**Last updated:** 2026-12-23
**Version:** 0.1.0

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

Mostra ao QA as chamadas de API que um aplicativo Android de teste faz, para conferir, filtrar e levar ao relato de bug.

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

- O sistema deve ler só o tráfego dos endereços que o usuário escolheu e repassar o restante sem abri-lo.

### Event-driven

- Quando o usuário liga a captura, o sistema deve listar os endereços que o aplicativo procura e permitir escolher quais ler.
- Quando o aplicativo faz uma chamada a um endereço escolhido, o sistema deve mostrar método, endereço, status, duração, cabeçalhos, corpo e resposta, com os mesmos filtros do navegador.
- Quando o celular é o emulador do SentinelQA, o sistema deve preparar o certificado sozinho e desfazê-lo quando a captura termina.
- Quando o celular não é o emulador do SentinelQA, o sistema deve oferecer o arquivo de configuração que o desenvolvedor inclui na versão de teste.
- Quando o aplicativo recusa o certificado, o sistema deve informar que a chamada não pôde ser lida e o motivo provável, sem tentar burlar a proteção.
- Quando a captura termina, o cabo é desligado ou o aplicativo fecha, o sistema deve devolver a rede do celular ao que era, na hora ou na próxima conexão.
- Quando o usuário relata um bug com a captura ligada, o sistema deve permitir escolher as chamadas que entram no relato.

### State-driven

### Unwanted-behavior (must-not)

- O sistema não deve instalar o certificado no Windows nem em um celular sem uma ação do usuário.
- O sistema não deve gravar em disco as chamadas capturadas antes de o usuário salvar um bug.
- O sistema não deve guardar a chave do certificado fora do cofre do sistema nem incluí-la em exportação, registro ou pedido à IA.
- O sistema não deve aceitar conexões ao proxy vindas de fora do computador.
- O sistema não deve esconder um certificado inválido do servidor testado.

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

1. [verified] Uma chamada HTTPS a um endereço escolhido aparece com corpo e resposta, e chega igual ao servidor — verified by `test/app-proxy.test.ts`, `test/e2e-app-api.test.ts`
2. [verified] Um endereço não escolhido passa sem ser aberto: o certificado que o aplicativo recebe é o do servidor — verified by `test/app-proxy.test.ts`
3. [verified] Um aplicativo que recusa o certificado aparece como não lido, com o motivo — verified by `test/app-proxy.test.ts`, `test/e2e-app-api.test.ts`
4. [verified] A rede do celular volta ao valor anterior ao desligar, e depois de uma queda, na próxima conexão — verified by `test/e2e-app-api.test.ts`
5. [verified] A chave não aparece em arquivo, exportação nem registro — verified by `test/app-proxy.test.ts`
6. [verified] O proxy recusa conexões de outro endereço que não o do próprio computador — verified by `test/app-proxy.test.ts`
7. [verified] Um servidor com certificado inválido gera um erro visível na lista — verified by `test/app-proxy.test.ts`
8. [verified] O bug leva só as chamadas escolhidas, mascaradas na exportação e no pedido à IA — verified by `test/e2e-app-api.test.ts`
9. [verified] A lista guarda no máximo 500 chamadas e corta corpos grandes com aviso — verified by `test/app-proxy.test.ts`

## Maturity

**MVP (committed):**

- Leitura de chamadas HTTP e HTTPS dos endereços escolhidos, no emulador do SentinelQA e em versões de teste preparadas.

**Future (aspirational, not committed):**

- Simular respostas, conferir chamadas em um teste e preparar uma cópia do APK.

## Out of scope for this spec

- Burlar a proteção de certificado fixo (pinning) de um aplicativo.
- Partes do aplicativo que são páginas web.

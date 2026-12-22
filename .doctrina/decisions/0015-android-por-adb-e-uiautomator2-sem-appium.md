# ADR 0015 — Android por adb e UiAutomator2, sem Appium

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** —
- **Landed:** 2026-12-22 — `src/main/android/index.ts`, `test/e2e-android.test.ts`

<!--
Evidence anchors the decision to reality. Once accepted, cite the file(s)
that prove this decision is actually implemented, in backticks, e.g.
"- **Evidence:** `proto/order.proto`, `services/gateway/grpc.ts`".
`doctrina validate` warns when cited evidence is missing on disk (the
decision drifted from the code) or when an accepted ADR cites none. For a
process decision with no code artifact, write "n/a — <why>".

Landed is the non-mutating "this decision is now implemented and verified
here" stamp. Many ADRs are accepted at design time with "Evidence: n/a — no
implementation yet"; once the capability ships, run
"doctrina decision land NNNN `path/to/proof.ts` ..." to record the date and
proof without editing the immutable body. A filled Landed satisfies the
accepted-ADR evidence check.
-->

## Context

O dono do produto pediu para testar aplicativos Android como já se testam sites: usar, inspecionar, mapear, relatar e automatizar. É preciso ler os elementos com identificadores e XPath, tocar e digitar, em um computador com Windows e poucas permissões.

## Decision

Falar com o celular pelo adb oficial do Google e pelo UiAutomator2 server do projeto Appium (Apache-2.0), instalado no aparelho como auxiliar. O SentinelQA conversa com o auxiliar direto, por uma porta local ligada ao cabo, sem o servidor Appium.

O adb do Android Studio é usado quando existe. Sem ele, a pessoa pede o download, feito do endereço do Google em uma versão fixa e conferida por SHA256. Os APKs do auxiliar vão dentro do instalador, já assinados.

## Alternatives considered

1. Appium completo: exige Node, driver e configuração na máquina da pessoa.
2. Só comandos do adb: `uiautomator dump` é lento e falha com animações, e `input text` não aceita acentos.
3. Aplicativo auxiliar próprio: seria mais um projeto, em Kotlin, para manter e assinar.

## Consequences

**Positive**

- Nada precisa ser instalado pela pessoa além do que o próprio SentinelQA oferece.
- Identificadores e XPaths são os mesmos que o Appium usa, e servem nos testes do time.

**Negative**

- Dois aplicativos auxiliares ficam no celular. O menu Mais os remove.
- Enquanto está aberto, o auxiliar aceita comandos sem senha também pela rede do celular. Por isso ele fecha um minuto depois de a pessoa sair da página e ao encerrar o SentinelQA, e a tela recomenda uma rede de confiança.
- Só um programa por vez pode usar a automação do aparelho.
- Exige Android 8 ou mais novo.

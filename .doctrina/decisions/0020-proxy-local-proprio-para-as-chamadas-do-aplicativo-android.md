# ADR 0020 — Proxy local próprio para as chamadas do aplicativo Android

- **Status:** proposed
- **Date:** 2026-12-23
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** `src/main/android/proxy.ts`, `src/main/android/certificate.ts`, `src/main/android/trust.ts`
- **Landed:** —

## Context

O QA precisa ver as chamadas de API de um aplicativo Android de teste, sem mudar o APK. O navegador expõe a rede dele, e o Android não: as chamadas só aparecem para quem está no caminho. Desde o Android 7, um aplicativo recusa certificados que o usuário instala e aceita só os do sistema, a menos que o desenvolvedor declare outra regra.

## Decision

O SentinelQA tem um proxy próprio, no processo principal, que escuta só em 127.0.0.1 e recebe o celular por `adb reverse`. Ele abre o HTTPS apenas dos endereços que a pessoa escolheu, com um certificado criado neste computador, e repassa o restante fechado.

- No emulador do SentinelQA, o certificado entra em uma pasta em memória montada sobre a de autoridades do sistema, e some ao desfazer ou desligar. O APK não muda.
- Em um celular, o SentinelQA só oferece a configuração de rede para o desenvolvedor incluir na versão de teste.
- O certificado é gerado com o módulo de criptografia do Node, sem dependência nova.
- A chave fica no cofre do sistema.

Vale só para o Android. O navegador continua sem proxy (ADR 0010).

## Alternatives considered

1. mitmproxy ou similar embarcado: exige outro programa de dezenas de MB, com ciclo de atualização e certificado próprios.
2. Reassinar o APK com outra configuração de rede: exige reinstalar o aplicativo e quebra recursos presos à assinatura.
3. Interceptar por instrumentação do processo (Frida): burla proteções do aplicativo, o que está fora do escopo.
4. VPN local em um aplicativo auxiliar: mais uma instalação no celular, e o problema do certificado continua.

## Consequences

**Positive**

- Funciona com o APK como ele é, no emulador, e nada fica instalado depois.
- O tráfego que a pessoa não escolheu não é lido.

**Negative**

- Aplicativos com certificado fixo ou que ignoram o proxy do Android não são lidos.
- O proxy vale para o aparelho inteiro enquanto está ligado.
- A partir do Android 14 as autoridades mudam de lugar: trocar a versão do emulador exige rever este caminho.
- Só HTTP/1.1: gRPC e HTTP/3 ficam de fora.

**Neutral**

- Um proxy de rede que pede autenticação ainda não é atendido.

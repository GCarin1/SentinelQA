# Change 0060-chamadas-de-api-do-aplicativo — Chamadas de API do aplicativo

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-23
- **Owner:**
- **Lane:** product
- **Affects specs:** apis-do-aplicativo

<!--
Optional, and usually absent. The closing docs gate reads COMMAND and FLAG
names out of the prose below and asks for documentation when it finds any.
It cannot tell a change from a mention: explaining an effect, or writing a
Scope boundaries line about what this deliberately does NOT touch, names
things just as loudly as changing them would.

When that happens, say so on the record instead of forcing the close:

- **Documented surface:** n/a — names two commands to explain an effect; alters neither

`none` reads the same as `n/a`, and a BARE one silences nothing — the
reason is the declaration.
-->

## Why

Ver as chamadas de API do aplicativo Android

## What

**Na tela.** O botão "Ver APIs", na página Aplicativo, abre ao lado do celular a lista de chamadas, com os filtros e o detalhe que o navegador já tem. Na primeira vez, ela mostra só os endereços que o aplicativo procura, e a pessoa escolhe quais ler. A escolha fica lembrada por aplicativo.

**Como lê.** Um proxy dentro do SentinelQA, aberto só para o próprio computador, recebe o tráfego do celular pelo cabo ou pelo emulador. Dos endereços escolhidos, ele abre o HTTPS com um certificado próprio, anota a chamada e a repassa ao servidor. Os demais passam fechados. A saída para a internet usa o proxy e os certificados que o Windows já usa.

**Como o aplicativo aceita o certificado.**

1. **Emulador do SentinelQA (`0059`), o caminho recomendado.** O certificado entra no sistema do emulador, sem mudar o APK. Some quando a captura termina.
2. **Celular ligado pelo cabo.** O SentinelQA gera a configuração de rede para o desenvolvedor incluir na versão de teste. Ela só vale em versões de depuração.

**No bug.** O relato permite escolher quais chamadas entram. Nada mais é salvo: a lista fica na memória e some ao fechar.

## O que já foi conferido

Experimento no emulador com Android 9 e um aplicativo de exemplo:

- Sem preparo, o Android recusou o certificado, como esperado.
- Com a configuração de rede no APK, o proxy leu método, endereço, corpo e resposta, sem nada instalado no celular.
- O emulador deu o acesso de administrador que o caminho 1 exige.

Falta conferir a troca do certificado no sistema do emulador. É a primeira tarefa: se não funcionar, o trabalho para e volta para decisão.

## Riscos e proteções

- **Dados sensíveis nas chamadas.** Tokens, senhas e dados pessoais passam pela lista. Ela fica só na memória, e o mascaramento vale na exportação, no pedido à IA e no perfil. Dentro do SentinelQA, a pessoa vê o conteúdo real.
- **Outros aplicativos do celular.** O proxy vale para o aparelho inteiro. Só os endereços escolhidos são abertos, mas uma chamada de outro aplicativo ao mesmo endereço também apareceria.
- **Celular sem rede.** O valor anterior do proxy é anotado antes da troca e devolvido ao desligar, ao fechar ou na próxima conexão. Se o cabo sair com a captura ligada, o celular fica sem internet até ser religado, e a tela explica como desfazer à mão.
- **Chave do certificado.** É criada neste computador, fica no cofre do Windows e nunca sai dele. O certificado não é instalado no Windows e vence em um ano.
- **Servidor de teste com certificado inválido.** Aparece como erro, em vez de ser aceito em silêncio.
- **Aplicativo que se protege.** Certificado fixo (pinning) não é burlado: a chamada aparece como não lida.
- **Aplicativo que ignora o proxy.** É comum nos feitos em Flutter. As chamadas não aparecem, e a tela diz isso quando nada chega.
- **Celular gerenciado pela empresa.** Pode proibir a troca. O erro é mostrado, sem tentativa de contornar.

## Decisões que a aprovação confirma

- O SentinelQA muda a rede do celular enquanto a captura está ligada.
- O certificado só entra sozinho no emulador do SentinelQA, nunca em um celular.
- As chamadas não são gravadas em disco fora de um bug salvo.

## Scope boundaries

- Depende da `0059` (emulador) e da `0058` (relato de bug no aplicativo)
- Fora desta versão: WebView, simular respostas, passo de teste que confere chamadas, chamadas no pedido do agente, HTTP/3, gRPC e o conteúdo de WebSocket
- Preparar uma cópia do APK com nova assinatura fica para depois, se o emulador não atender: exige reinstalar o aplicativo e quebra recursos presos à assinatura
- Publicação só na `develop`

## Verification

<!--
How you will know the change is correctly applied. Use checkboxes: every
box here is a claim that must be PROVEN before the change is done.
`doctrina change archive` refuses to archive while any box below is
unchecked (pass --force to archive anyway and record the gap). Distinguish
"task marked done" from "verification passed" — link the evidence.
-->

- [x] Automated checks pass (`doctrina verify`, or the project's typecheck/test/build).
- [x] Each criterion this change writes cites the proof that exists — a test, a signed-off [manual] check — or stays [unverified] in a spec that declares `Implementation: planned — <why>` (`doctrina coverage`).

## Open questions

Nenhuma.

<!-- doctrina:applied-deltas specs/apis-do-aplicativo/delta.md=text:38f5f46e -->

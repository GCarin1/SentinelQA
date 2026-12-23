# Change 0058-relatar-bug-partir-aplicativo — Relatar bug a partir do aplicativo Android

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-23
- **Owner:**
- **Lane:** product
- **Affects specs:** captura-de-bugs, modo-agente, aplicativo-android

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

Relatar bug a partir do aplicativo Android

## What

**Quatro formas de relatar.**

- **Tela:** "Relatar bug desta tela", no menu Mais da página Aplicativo.
- **Elemento:** "Relatar bug" no painel do elemento inspecionado. Usa a imagem que já estava parada, e não uma nova.
- **Teste que falhou:** o mesmo botão que os testes de site já têm.
- **Agente:** cria o bug durante a execução, como já faz em sites. Hoje ele só anota o defeito na conversa.

As três primeiras abrem o painel de relato que já existe, com marcar, cobrir e organizar com IA. Nada é salvo sem a confirmação da pessoa. A do agente é salva sem revisão, aparece como bug novo e pode ser editada ou excluída.

**O que o bug leva.**

- Captura da tela inteira em PNG, na resolução do celular, e a do elemento, quando houver.
- Aplicativo, versão, tela (activity), aparelho, versão do Android e tamanho da tela.
- Localizador, identificador, descrição, classe, posição e tamanho do elemento.
- Passos: os do teste até a falha, ou os do cenário do agente até o defeito. Em um relato manual não há passos gravados, e a pessoa os escreve.
- Registro do fechamento, quando o aplicativo fechou por um erro.

**Aplicativo que fecha sozinho.** A página avisa e oferece "Relatar bug", com a última tela confirmada do aplicativo. Essa imagem fica só na memória e é descartada ao trocar de aplicativo ou de celular. Um travamento sem fechamento aparece no relato só como a mensagem do Android, porque o sistema não libera o registro dele.

**Depois de salvo.** O bug entra na mesma lista, nas mesmas exportações e no perfil. "Abrir aplicativo" substitui "Abrir página" no reteste, sem limpar os dados. "Criar teste" leva o pedido ao agente já no modo Aplicativo.

## Riscos e proteções

- **Outro aplicativo na imagem.** O aplicativo em teste precisa estar na frente antes e depois da captura. Janelas de permissão e de erro do Android são aceitas. Fora disso, o relato sai sem imagem e diz o motivo.
- **Barra de status e notificações.** Podem aparecer na captura, e o Android não informa ao SentinelQA quando uma notificação está sobre a tela. No relato manual, a pessoa vê e cobre antes de salvar. No do agente não há essa revisão: o formulário do agente avisa, e a imagem pode ser coberta depois.
- **Texto visível em campos.** Aparece na imagem, mas não nos dados técnicos. Campo de senha aparece como o aplicativo o mostra.
- **Registro do fechamento.** A mensagem de erro pode conter dados digitados. Só entra o fechamento mais recente do aplicativo em teste, dos últimos 10 minutos, limitado a 8 mil caracteres. O restante do registro do celular é descartado na leitura. O mascaramento vale na exportação, no pedido à IA e no perfil, e pode não reconhecer todo dado pessoal.
- **IA.** Recebe só o texto, mascarado quando a opção está ligada. A imagem não é enviada.
- **Conteúdo do aplicativo tentando dar ordens à IA.** Fica dentro do bloco de evidência, com a mesma proteção dos relatos de site.
- **Tela protegida pelo aplicativo.** Não é contornada: o relato sai sem imagem.
- **Bugs que já existem.** O formato só ganha um campo novo e opcional. Nenhum bug salvo é alterado.

## Decisões que a aprovação confirma

- O agente salva o bug sem revisão, como em sites.
- O registro do fechamento entra sozinho no relato, à vista da pessoa.
- A barra de status fica na captura: ela mostra hora, rede e bateria, úteis no relato.

## Scope boundaries

- Fora: o painel com as mensagens gerais do aplicativo (logcat), vídeo da falha, chamadas de API do aplicativo e iPhone
- Não há relato durante uma gravação, um teste ou um agente em andamento: o celular está reservado
- O agente conduzido pela IDE continua só no navegador
- "Propor correção com IA" continua indisponível em testes de aplicativo
- Publicação só na `develop`
- Sem celular real no ambiente de desenvolvimento: a conferência é no emulador com Android 9 e no celular simulado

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

<!-- doctrina:applied-deltas specs/aplicativo-android/delta.md=a65ce685,bc320639,1b375cbf,d90b5a5b specs/captura-de-bugs/delta.md=d2e96df2,cce020ab,83968f42,39f1a562,18e45dfd,a6292a75,fabd2301,298103e8,531e5c7b,5087d0a4,0e93354f,339c3770,b8b50a59,4f74f0ab,2ab6d484,73a6dcc2,9aaaecbb,ef368b40,d90b5a5b specs/modo-agente/delta.md=25595050,80502fb7,d90b5a5b -->

# Spec — aplicativo-android

**Capability:** aplicativo-android
**Status:** active
**Implementation:** verified — e2e com celular simulado e uso em emulador Android 9; faltam celulares reais e Windows
**Realizes:** SC7
**Last updated:** 2026-12-22
**Version:** 0.8.0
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
- Quando a pessoa grava no aplicativo, o sistema deve abri-lo do começo e transformar cada toque, toque longo, texto e verificação em um passo, sem IA.
- Quando a pessoa rola a tela durante a gravação e usa um elemento em seguida, o sistema deve gravar a rolagem até esse elemento.
- Quando o toque gravado não tem um elemento que o identifique, o sistema deve gravar a posição e avisar que ela pode falhar em outro aparelho.
- Quando um teste de aplicativo é executado, o sistema deve abrir o aplicativo do começo no aparelho conectado e repetir os passos sem chamar um modelo.
- Quando o aplicativo fecha sozinho ou para de responder durante um passo, o sistema deve dizer isso no motivo da falha.
- Quando não há aparelho para os testes de aplicativo de um grupo, o sistema deve informar quantos não foram executados, sem contá-los como falha.
- Quando o celular é desconectado durante o trabalho de um agente, o sistema deve encerrar o agente com o motivo.
- Quando o aplicativo em uso fecha por um erro enquanto a página está aberta, o sistema deve avisar e oferecer o relato com a última tela dele.
- Quando a pessoa pede o emulador, o sistema deve baixar a versão oficial do Google, conferi-la antes do uso e continuar um download interrompido de onde parou.
- Quando a pessoa liga o emulador, o sistema deve esperar o Android dele responder e mostrar a tela como a de um celular.
- Quando falta a virtualização do Windows, o sistema deve avisar antes de baixar o arquivo maior e mostrar como ligá-la.
- Quando a pessoa remove o emulador, o sistema deve apagar tudo o que ele ocupa no disco, depois de confirmar.
- Quando o SentinelQA fecha, o sistema deve desligar o emulador que ele abriu.
- Quando o usuário pede para ver as tags, o sistema deve reabrir o aplicativo escolhido e mostrar os eventos que o Firebase Analytics anota no registro do Android, só desse aplicativo.
- Quando a leitura das tags termina, o sistema deve devolver o registro do Android ao que era.
- Quando o usuário verifica a acessibilidade do aplicativo, o sistema deve listar por gravidade os problemas da tela aberta, mostrar cada elemento nela e permitir relatar um bug com a imagem.

### State-driven

- Enquanto um agente usa o celular, o sistema deve recusar testes, gravações, mapas e toques da pessoa, exceto os toques feitos quando o agente a espera.

### Unwanted-behavior (must-not)

- O sistema não deve guardar no mapa o que foi digitado em campos, nem telas de outros aplicativos.
- O sistema não deve encerrar um serviço adb que ele não abriu.
- O sistema não deve limpar os dados do aplicativo antes de um teste ou de uma gravação sem que a pessoa ligue essa opção.
- O sistema não deve aceitar toques da pessoa na imagem do celular enquanto um teste o usa.
- O sistema não deve mostrar, nos passos gravados, a senha digitada em um campo de senha.
- O sistema não deve gravar em disco a última tela do aplicativo antes de a pessoa salvar um bug.
- O sistema não deve começar o download do emulador sem espaço livre suficiente no disco.
- Se a imagem da tela não puder ser lida, então o sistema deve avisar que o contraste não foi medido.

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
11. [verified] A gravação vira um teste em Gherkin que passa ao ser executado sem IA — verified by `test/e2e-android-tests.test.ts`
12. [verified] O passo acha o elemento pelo identificador, pela descrição, pelo texto ou pela dica, e rola a tela até ele quando preciso — verified by `test/android-driver.test.ts`
13. [verified] Um toque sem elemento é gravado pela posição, com aviso — verified by `test/android-driver.test.ts`, `test/e2e-android-tests.test.ts`
14. [verified] O fechamento do aplicativo aparece como motivo da falha do passo — verified by `test/android-driver.test.ts`
15. [verified] Sem aparelho, o grupo informa os testes de aplicativo que não rodaram e executa os outros — verified by `test/e2e-android-tests.test.ts`
16. [verified] Os dados do aplicativo só são limpos com a opção ligada — verified by `test/e2e-android-tests.test.ts`
17. [verified] A senha gravada não aparece nos passos e fica fora da exportação — verified by `test/e2e-android-tests.test.ts`
18. [verified] A imagem não aceita toques enquanto o agente trabalha e volta a aceitar quando ele espera a pessoa — verified by `test/e2e-android-agent.test.ts`
19. [verified] A desconexão encerra o agente com o motivo — verified by `test/e2e-android-agent.test.ts`
20. [verified] O fechamento por erro aparece na página, e o relato aberto por ele traz a última tela e o registro — verified by `test/e2e-app-bug.test.ts`
21. [verified] O emulador é baixado, conferido, instalado e removido por inteiro, e um arquivo diferente do oficial é descartado — verified by `test/emulator.test.ts`
22. [verified] Um download interrompido continua de onde parou — verified by `test/emulator.test.ts`
23. [verified] A falta de virtualização ou de espaço aparece antes do arquivo maior, com a orientação — verified by `test/emulator.test.ts`, `test/e2e-emulator.test.ts`
24. [verified] O emulador liga, abre a tela sozinho, desliga pelo menu e fecha com o SentinelQA — verified by `test/e2e-emulator.test.ts`
25. [verified] Os eventos do aplicativo aparecem com os valores, sem os de outro aplicativo nem os de antes — verified by `test/e2e-tags.test.ts`
26. [verified] Terminar desliga o registro detalhado do Firebase — verified by `test/e2e-tags.test.ts`
27. [verified] Um problema da tela é destacado no celular e vira bug com o que corrigir — verified by `test/e2e-app-accessibility.test.ts`
28. [verified] Nome, rótulo, área de toque na densidade do aparelho, nome repetido e contraste são conferidos sem acusar item cortado, desligado ou de outro aplicativo — verified by `test/app-accessibility.test.ts`
29. [verified] Uma tela protegida mostra o aviso e as outras regras continuam valendo — verified by `test/e2e-app-accessibility.test.ts`
30. [verified] Uma linha baixa de lista é acusada, a cortada pela borda não, e o rótulo dentro do campo vale como nome dele — verified by `test/app-accessibility.test.ts`
31. [verified] O registro detalhado do Firebase também desliga ao fim de um teste de aplicativo — verified by `test/e2e-tags.test.ts`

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

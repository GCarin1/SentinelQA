# Spec — distribuicao

**Capability:** distribuicao
**Status:** active
**Implementation:** planned — especificado antes do código
**Realizes:** SC6
**Last updated:** 2026-12-22
**Version:** 0.8.0

## Purpose

Publica versões do SentinelQA no GitHub e as entrega ao usuário dentro do aplicativo.

## Requirements (EARS)

### Ubiquitous

- O sistema deve publicar instaladores para Windows 10 ou mais recente e para macOS 13 ou mais recente, em Apple Silicon e Intel.
- O sistema deve incluir em cada release notas detalhadas, instalador e SHA256SUMS.txt.
- O sistema deve gerar os instaladores do Mac para os dois processadores sem depender de uma máquina com Apple Silicon.

### Event-driven

- Quando a develop recebe uma versão, o sistema deve publicar uma pré-release no GitHub.
- Quando a main recebe uma versão, o sistema deve publicar uma release estável no GitHub.
- Quando existe uma versão mais nova no GitHub, o sistema deve exibir um botão de atualização.
- Quando o usuário aciona o botão de atualização, o sistema deve baixar a versão nova enquanto ele continua trabalhando.
- Quando o usuário procura uma versão nova em Sobre, o sistema deve informar o resultado da busca.
- Quando o usuário escolhe receber versões de teste, o sistema deve oferecer também as pré-releases.
- Quando a versão nova está baixando, o sistema deve mostrar o progresso em uma barra no lugar do botão.
- Quando a versão nova termina de baixar, o sistema deve oferecer o botão de reiniciar e aplicá-la quando o usuário o acionar ou fechar o aplicativo.
- Quando existe uma versão nova, o sistema deve oferecer, ao lado do botão de atualização, as notas dela antes do download.
- Quando o usuário abre Novidades nas Configurações, o sistema deve mostrar as notas das versões que pode baixar, da instalada e das anteriores do canal escolhido.
- Quando as notas não podem ser lidas, o sistema deve informar o motivo e permitir tentar de novo.
- Quando o usuário executa o comando de instalação no Terminal do Mac, o sistema deve baixar a versão do canal escolhido, conferir o SHA256 e instalar sem administrador.
- Quando a versão nova é aplicada no Mac, o sistema deve trocar o aplicativo só depois de ele fechar e voltar à versão anterior se a troca falhar.
- Quando a versão traz um instalador de Apple Silicon que não foi aberto em um Mac com esse processador, as notas devem dizer isso.
- Quando o usuário instala pelo terminal do Windows com uma desinstalação em andamento, o sistema deve esperar que ela termine antes de instalar.
- Quando a instalação pelo terminal do Windows termina, o sistema deve conferir os arquivos essenciais e informar o que falta.
- Quando a versão nova é aplicada no Windows com uma IDE ligada ao SentinelQA, o sistema deve concluir a troca mesmo que a IDE reabra o processo dele.
- Quando outro programa impede a troca de versão no Windows, o sistema deve manter a versão anterior funcionando e informar quais programas fechar.

### Unwanted-behavior (must-not)

- O sistema não deve oferecer uma pré-release a quem usa a versão estável e não escolheu receber versões de teste.
- O sistema não deve depender da ordem da lista de releases para achar a versão mais nova.
- O sistema não deve reiniciar para atualizar sem o pedido do usuário nem com um agente ou teste em execução.
- O sistema não deve oferecer uma versão que não tem instalador para o sistema e o processador do usuário.
- O sistema não deve instalar no Mac um download cujo SHA256 não confere com o publicado.
- O sistema não deve deixar de abrir porque faltam os arquivos usados só no Android.

## Acceptance criteria

1. [unverified] Um push com versão na develop cria uma pré-release com instalador, notas e SHA256SUMS.txt.
2. [unverified] Um push com versão na main cria uma release estável com instalador, notas e SHA256SUMS.txt.
3. [unverified] O hash do instalador baixado confere com SHA256SUMS.txt.
4. [unverified] O aplicativo em versão anterior exibe o botão e passa para a versão nova ao acioná-lo.
5. [verified] A versão mais nova é escolhida pelo número em qualquer ordem da lista, com e sem versões de teste — verified by `test/updates.test.ts`
6. [verified] O download termina sem reiniciar, e só o segundo acionamento instala — verified by `test/updater.test.ts`
7. [verified] A faixa mostra a barra e depois o botão de reiniciar — verified by `test/e2e-lessons.test.ts`
8. [verified] As notas publicadas são lidas sem hash, commit nem instruções de instalação, no canal do usuário — verified by `test/notes.test.ts`
9. [verified] O botão ao lado do Atualizar abre as notas da versão nova — verified by `test/e2e-lessons.test.ts`
10. [verified] A troca no Mac espera o aplicativo fechar, recusa um download adulterado e desfaz uma troca que falhou — verified by `test/mac-update.test.ts`
11. [verified] O comando do Terminal escolhe a versão mais nova do canal e recusa um download adulterado — verified by `test/mac.test.ts`
12. [verified] Cada sistema e processador só recebe uma versão que tem o instalador dele — verified by `test/updates.test.ts`
13. [unverified] Antes de cada publicação, o aplicativo instala e abre em um Mac com Intel, e o instalador de Apple Silicon tem a assinatura, o processador e a versão conferidos.
14. [verified] As notas dizem que o instalador de Apple Silicon não foi aberto antes de publicar — verified by `test/release.test.ts`
15. [unverified] No Windows, o comando de instalação executado logo depois de desinstalar deixa um aplicativo que abre.
16. [verified] Sem os arquivos de fora do pacote, o aplicativo pede para instalar de novo em vez de mostrar o erro do arquivo — verified by `test/installed.test.ts`
17. [unverified] Antes de cada publicação, o Windows atualiza o aplicativo com um processo que se reabre como o da IDE, e ele abre depois.

## Maturity

**MVP (committed):**\n\n- Release automática por branch e atualização pelo aplicativo, no Windows e no Mac.\n\n**Future (aspirational, not committed):**\n\n- Linux e instalador assinado.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.

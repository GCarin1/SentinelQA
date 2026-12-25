<!-- delta body below -->

# Spec — testes-manuais

**Capability:** testes-manuais
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC4
**Depends on:** navegador, captura-de-bugs, exportacao, perfil
**Last updated:** 2026-12-25
**Version:** 0.1.0

## Purpose

Registra o que a pessoa testa com as próprias mãos: roteiros com passo e resultado esperado, e sessões exploratórias com objetivo e tempo.

## Requirements (EARS)

### Ubiquitous

- O sistema deve guardar neste computador os roteiros, as execuções deles e as sessões exploratórias.
- O sistema deve manter no máximo um trabalho manual em andamento e continuar nele quando o aplicativo reabre.

### Event-driven

- Quando a pessoa executa um roteiro, o sistema deve mostrar os passos ao lado do site e guardar o resultado de cada um: passou, falhou ou bloqueado, com nota.
- Quando a pessoa relata o bug de um passo, o sistema deve preencher o relato com os passos feitos, o resultado atual e o esperado, e ligar o bug salvo ao passo.
- Quando a pessoa abre uma sessão exploratória com objetivo e tempo, o sistema deve mostrar o tempo decorrido e guardar notas, problemas, dúvidas e telas na ordem em que foram feitos.
- Quando a pessoa navega no embutido durante a sessão, o sistema deve juntar as páginas visitadas e as chamadas com falha.
- Quando a pessoa conclui o trabalho, o sistema deve mostrar o registro com os bugs relatados e permitir copiar ou exportar o resumo em Markdown.
- Quando a pessoa exporta o perfil, o sistema deve incluir os roteiros e os trabalhos feitos, sem as telas.

### Unwanted behavior

- O sistema não deve mudar uma execução já iniciada quando o roteiro é editado.
- O sistema não deve guardar os parâmetros dos endereços visitados na sessão.
- O sistema não deve concluir um roteiro com passos sem resultado antes de avisar quantos faltam.

## Acceptance criteria

1. [verified] O pior resultado dos passos é o resultado do roteiro, e editar o roteiro não muda a execução iniciada — verified by `test/manual.test.ts`
2. [verified] Um roteiro escrito na página é executado ao lado do site e o bug salvo aparece ligado ao passo — verified by `test/e2e-manual.test.ts`
3. [verified] A sessão mostra notas, telas, páginas e chamadas com falha, e a exportação grava o resumo e as imagens — verified by `test/e2e-manual.test.ts`
4. [verified] As páginas e as chamadas são guardadas uma vez e sem os parâmetros do endereço — verified by `test/manual.test.ts`
5. [verified] O perfil leva roteiros e trabalhos para outro computador, sem repetir, sem telas e com os dados pessoais mascarados — verified by `test/manual.test.ts`

## Maturity

**MVP (committed):**

- Roteiros, execuções e sessões exploratórias em um computador.

**Future (aspirational, not committed):**

- Roteiros na pasta do projeto, para a equipe.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.

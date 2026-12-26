# Findings — 0089-varios-bugs-em-lista-e-juncao

- **Reviewer:** subagente revisor, de outro modelo, somente leitura

## Findings

- edge-case: importar de novo um perfil perdia os itens que o bug ganhou depois. Corrigido. — Repro: `npx vitest run test/bug-merge.test.ts -t "ganhou depois"`
- contract-break: um bug reunido sumia do teste e da atividade do agente que o relatou. Corrigido. — Repro: `npx vitest run test/bug-merge.test.ts -t "continua na atividade"`
- error-path: juntar ou separar durante um envio perdia o endereço criado na outra ferramenta. Corrigido por leitura, com a recusa no processo principal. — Repro: `npx vitest run test/bug-merge.test.ts`
- error-path: um item com uma captura que sumiu não podia ser separado. Corrigido. — Repro: `npx vitest run test/bug-merge.test.ts -t "não impede a separação"`
- edge-case: separar um item não devolvia a ligação com o teste manual. Corrigido. — Repro: `npx vitest run test/bug-merge.test.ts -t "passa a apontar"`
- edge-case: o aviso de bug parecido confundia telas de sites que guardam a rota depois do #. Corrigido. — Repro: `npx vitest run test/bug-similar.test.ts -t "mesmo elemento"`
- edge-case: o relato que passava pela lista perdia o trabalho manual e o passo. Corrigido. — Repro: `npx vitest run test/bug-merge.test.ts -t "guarda o trabalho"`
- unproven-criterion: a cobertura da captura de um item não passava pela busca do relato dono dela. Corrigido. — Repro: `npx vitest run test/bug-merge.test.ts -t "captura coberta"`

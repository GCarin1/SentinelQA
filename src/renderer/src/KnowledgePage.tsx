import { useEffect, useState } from 'react'
import type { KnowledgeDoc } from '../../shared/knowledge'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'

const EMPTY = { id: null as number | null, title: '', content: '' }

export function KnowledgePage({ notify }: { notify: (notice: Notice | null) => void }) {
  const [docs, setDocs] = useState<KnowledgeDoc[]>([])
  const [doc, setDoc] = useState(EMPTY)
  const act = (work: Promise<KnowledgeDoc[]>, done?: () => void) =>
    work
      .then((next) => {
        setDocs(next)
        done?.()
      })
      .catch((error) => notify({ kind: 'erro', text: messageOf(error) }))

  useEffect(() => void act(sentinel.listKnowledge()), [])

  return (
    <div className="bugs">
      <div className="list-pane">
        <div className="row list-tools">
          <button onClick={() => setDoc(EMPTY)}>Nova</button>
          <button onClick={() => act(sentinel.importKnowledge())}>Importar arquivos</button>
        </div>
        <ul className="bug-list scroll">
          {docs.map((item) => (
            <li key={item.id}>
              <button aria-current={item.id === doc.id ? 'true' : undefined} onClick={() => setDoc(item)}>
                <span>{item.title}</span>
                <small>{item.content.length.toLocaleString('pt-BR')} caracteres</small>
              </button>
            </li>
          ))}
          {docs.length === 0 && <li className="hint pad">Nenhuma especificação ainda.</li>}
        </ul>
      </div>
      <form
        className="bug-detail scroll knowledge"
        onSubmit={(event) => {
          event.preventDefault()
          void act(sentinel.saveKnowledge(doc), () => {
            notify({ kind: 'ok', text: 'Especificação salva.' })
            setDoc(EMPTY)
          })
        }}
      >
        <div>
          <h2>{doc.id === null ? 'Nova especificação' : 'Editar especificação'}</h2>
          <p className="hint">
            Regras de negócio, critérios de aceite e contratos de API do sistema testado. O agente lê isto antes de criar
            testes, junto com a base de práticas de front e back que já vem no aplicativo. Um arquivo OpenAPI ou Swagger é
            resumido por operação ao importar. De um documento do Word entram títulos, textos, listas e tabelas, e de um PDF, o texto. As imagens ficam de fora.
          </p>
        </div>
        <label>
          Título
          <input value={doc.title} required onChange={({ target }) => setDoc({ ...doc, title: target.value })} />
        </label>
        <label className="grow">
          Conteúdo
          <textarea value={doc.content} required onChange={({ target }) => setDoc({ ...doc, content: target.value })} />
        </label>
        <div className="row wrap">
          <button className="primary">Salvar</button>
          {doc.id !== null && (
            <button
              type="button"
              className="danger"
              onClick={() => {
                if (confirm(`Excluir "${doc.title}"?`)) void act(sentinel.deleteKnowledge(doc.id!), () => setDoc(EMPTY))
              }}
            >
              Excluir
            </button>
          )}
        </div>
      </form>
    </div>
  )
}

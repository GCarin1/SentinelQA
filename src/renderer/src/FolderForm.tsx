import { useId, useState } from 'react'

interface Props {
  folders: string[]
  initial: string
  save: (folder: string) => void
  cancel: () => void
}

/** Escolhe uma pasta existente ou escreve uma nova. */
export function FolderForm({ folders, initial, save, cancel }: Props) {
  const [name, setName] = useState(initial)
  const list = useId()
  return (
    <form
      className="row wrap tagging"
      onSubmit={(event) => {
        event.preventDefault()
        save(name)
      }}
    >
      <input
        autoFocus
        aria-label="Pasta"
        list={list}
        placeholder="Cadastro/Clientes, ou vazio para tirar"
        value={name}
        onChange={({ target }) => setName(target.value)}
      />
      <datalist id={list}>
        {folders.map((folder) => (
          <option key={folder} value={folder} />
        ))}
      </datalist>
      <button className="primary">Mover</button>
      <button type="button" onClick={cancel}>
        Cancelar
      </button>
    </form>
  )
}

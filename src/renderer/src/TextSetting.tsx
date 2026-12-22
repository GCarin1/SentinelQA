import { useState } from 'react'

interface Props {
  label: string
  initial: string
  action: string
  secret?: boolean
  placeholder?: string
  submit: (value: string) => Promise<unknown>
}

/** Campo de texto que só vale depois do botão. */
export function TextSetting({ label, initial, action, secret, placeholder, submit }: Props) {
  const [value, setValue] = useState(initial)
  return (
    <form
      className="row"
      onSubmit={(event) => {
        event.preventDefault()
        void submit(value.trim())
      }}
    >
      <label>
        {label}
        <input
          type={secret ? 'password' : 'text'}
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          value={value}
          onChange={({ target }) => setValue(target.value)}
        />
      </label>
      <button disabled={value.trim() === initial}>{action}</button>
    </form>
  )
}

import { createContext, Script } from 'node:vm'

const context = createContext({})
const script = new Script('run()')

/** Roda com um tempo máximo, até no meio de uma expressão regular. Null quando o tempo acaba. */
export function within<T>(milliseconds: number, run: () => T): T | null {
  context.run = run
  try {
    return script.runInContext(context, { timeout: milliseconds }) as T
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') return null
    throw error
  } finally {
    delete context.run
  }
}

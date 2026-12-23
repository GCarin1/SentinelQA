// Diz se um problema aceito ainda é o mesmo. O projeto exportado leva este arquivo inteiro, então ele não importa nada.

/** Onde um problema está, e a marca do conteúdo do elemento. */
export interface Spot {
  place: string
  mark?: string
}

/** Endereço de um elemento, sem o que está digitado nele: pode ser uma senha. */
export const placeOf = (target: (string | string[])[]): string => target.flat().join(' ').replace(/\[value[$^*~|]?="(?:[^"\\]|\\.)*"\]/g, '')

/** Resumo do conteúdo, sem o valor digitado e sem o que a própria verificação escreve no elemento. */
export function markOf(html: string): string {
  const own = html.replace(/\sxmlns="alvo-\d+"/g, '')
  // O verificador corta um elemento longo na primeira tag. Cortar um pouco antes dá sempre o mesmo resultado.
  const short = own.length > 270 ? own.slice(0, own.indexOf('>') + 1) : own
  let hash = 2_166_136_261
  for (const char of short.replace(/\svalue="[^"]*"/g, '')) hash = Math.imul(hash ^ char.codePointAt(0)!, 16_777_619) >>> 0
  return hash.toString(36)
}

/** Um endereço que só conta posição ou tipo passa a ser de outro elemento quando a página muda. */
const moves = (place: string) => /:nth-|^[a-z][a-z\d-]*$/i.test(place) && !/^(html|body)$/i.test(place)

/**
 * Para cada elemento da página, qual aceite o cobre, ou -1.
 * Cada elemento aceito vale para um só: um novo, mesmo igual a ele, fica de fora.
 */
export function matchAccepted(accepted: { elements: string[]; marks?: string[] }[], page: Spot[]): number[] {
  const left: (Spot & { owner: number })[] = []
  const key = ({ place, mark = '' }: Spot) => JSON.stringify([place, mark])
  accepted.forEach(({ elements, marks }, owner) => {
    const own = elements.map((place, index) => ({ place, mark: marks?.[index] || undefined, owner }))
    // O mesmo elemento aceito duas vezes não abre lugar para outro.
    const before = left.map(key)
    for (const item of own) {
      const known = before.indexOf(key(item))
      if (known < 0) left.push(item)
      else before.splice(known, 1)
    }
  })
  const owners = page.map(() => -1)
  const take = (index: number, from: number) => {
    if (from >= 0) owners[index] = left.splice(from, 1)[0]!.owner
  }
  const open = () => page.map((spot, index) => ({ ...spot, index })).filter(({ index }) => owners[index] === -1)
  // O mesmo elemento no mesmo endereço.
  for (const { index, place, mark } of open()) take(index, left.findIndex((item) => item.place === place && (!item.mark || !mark || item.mark === mark)))
  // O mesmo elemento em outro endereço, porque a página ganhou ou perdeu outros. Na dúvida entre iguais, nenhum.
  for (const mark of new Set(open().flatMap((item) => item.mark ?? []))) {
    const same = open().filter((item) => item.mark === mark)
    if (same.length <= left.filter((item) => item.mark === mark).length) for (const { index } of same) take(index, left.findIndex((item) => item.mark === mark))
  }
  // O conteúdo mudou, mas o endereço é só dele.
  for (const { index, place } of open()) if (!moves(place)) take(index, left.findIndex((item) => item.place === place))
  return owners
}

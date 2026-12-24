import type { BlockProps, SearchItem } from './common'
import { DENSITIES, TEXT_SIZES } from '../../../shared/preferences'
import { Views } from '../ui/Views'

/** Tamanho do texto e das listas. */
export const textItems: SearchItem[] = [
  { id: 'tamanho-texto', label: 'Tamanho do texto', words: 'fonte letra zoom grande maior aumentar' },
  { id: 'densidade', label: 'Listas', words: 'densidade compacta confortável linha espaço altura' },
]

const SIZES = ['Normal', 'Grande', 'Maior']
const ROWS = ['Confortável', 'Compacta']

export function TextBlock({ settings, save }: BlockProps) {
  return (
    <>
      <h3>Texto e listas</h3>
      <div className="pair text-settings">
        <div id="tamanho-texto" tabIndex={-1}>
          <span aria-hidden>Tamanho do texto</span>
          <Views label="Tamanho do texto" options={SIZES} active={TEXT_SIZES.indexOf(settings.textSize)} change={(index) => void save({ textSize: TEXT_SIZES[index]! })} />
        </div>
        <div id="densidade" tabIndex={-1}>
          <span aria-hidden>Listas</span>
          <Views label="Listas" options={ROWS} active={DENSITIES.indexOf(settings.density)} change={(index) => void save({ density: DENSITIES[index]! })} />
        </div>
      </div>
      <p className="hint">
        O tamanho vale para todo o SentinelQA. O site testado e as capturas não mudam. Em uma janela pequena, o texto cresce só até caber.
      </p>
    </>
  )
}

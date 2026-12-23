import { Search, X } from 'lucide-react'
import { useState } from 'react'
import {
  failed,
  hostOf,
  isApi,
  matchesFilter,
  NO_FILTER,
  STATUS_FILTERS,
  type NetworkFilter,
  type StatusFilter,
} from '../../shared/network'
import type { NetworkEntry, Settings } from '../../shared/types'

const SLOW = [300, 1000, 3000]

export function shortUrl(url: string): string {
  if (!URL.canParse(url)) return url
  const { host, pathname, search } = new URL(url)
  return `${host}${pathname}${search}`
}

type Save = (patch: Partial<Settings>) => Promise<void>

/** Lista de chamadas com os filtros, igual no navegador e no aplicativo Android. */
export function useNetworkList(network: NetworkEntry[], settings: Settings, save: Save) {
  // O endereço procurado é do sistema aberto agora. O resto do filtro volta na próxima vez.
  const [search, setSearch] = useState('')
  const [host, setHost] = useState('')
  const [selected, setSelected] = useState<number | null>(null)
  const hosts = [...new Set(network.map((entry) => hostOf(entry.url)).filter(Boolean))].sort()
  const methods = [
    ...new Set([...network.map(({ method }) => method), ...(settings.networkFilter.method ? [settings.networkFilter.method] : [])]),
  ].sort()
  const filter: NetworkFilter = { ...settings.networkFilter, host: hosts.includes(host) ? host : '' }
  const rows = network.filter((entry) => matchesFilter(entry, filter, search)).toReversed()
  const current = rows.find((entry) => entry.id === selected)
  const change = (patch: Partial<NetworkFilter>) => void save({ networkFilter: { ...settings.networkFilter, ...patch } })
  const filtering = search !== '' || JSON.stringify(filter) !== JSON.stringify(NO_FILTER)
  const clear = () => {
    setSearch('')
    setHost('')
    change(NO_FILTER)
  }
  return { network, hosts, methods, filter, rows, current, change, filtering, clear, search, setSearch, setHost, selected, setSelected }
}

type List = ReturnType<typeof useNetworkList>

export function NetworkFilters({ list }: { list: List }) {
  const { network, hosts, methods, filter, rows, change, filtering, clear, search, setSearch, setHost } = list
  return (
    <div className="filters" role="group" aria-label="Filtrar requisições">
      <button
        aria-pressed={filter.api}
        title="Esconde páginas, imagens, estilos, fontes e scripts"
        onClick={() => change({ api: !filter.api })}
      >
        Só APIs
      </button>
      <label className="search">
        <Search size={14} aria-hidden />
        <input
          type="search"
          aria-label="Buscar requisições"
          placeholder="Buscar no endereço"
          value={search}
          onChange={({ target }) => setSearch(target.value)}
        />
      </label>
      <select aria-label="Método" value={filter.method} onChange={({ target }) => change({ method: target.value })}>
        <option value="">Todos os métodos</option>
        {methods.map((method) => (
          <option key={method}>{method}</option>
        ))}
      </select>
      <select aria-label="Status" value={filter.status} onChange={({ target }) => change({ status: target.value as StatusFilter })}>
        {/* Uma chave numérica vem antes das outras em um objeto. */}
        {(['', 'falha', '2', '3', '4', '5', 'sem'] as const).map((status) => (
          <option key={status} value={status}>
            {STATUS_FILTERS[status]}
          </option>
        ))}
      </select>
      {hosts.length > 1 && (
        <select aria-label="Domínio" value={filter.host} onChange={({ target }) => setHost(target.value)}>
          <option value="">Todos os domínios</option>
          {hosts.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      )}
      <select aria-label="Duração" value={filter.slow} onChange={({ target }) => change({ slow: Number(target.value) })}>
        <option value={0}>Qualquer duração</option>
        {SLOW.map((ms) => (
          <option key={ms} value={ms}>
            {ms < 1000 ? `${ms} ms ou mais` : `${ms / 1000} s ou mais`}
          </option>
        ))}
      </select>
      <Counter shown={rows.length} total={network.length} />
      {filtering && (
        <button className="icon" aria-label="Limpar filtros" title="Limpar filtros" onClick={clear}>
          <X size={14} />
        </button>
      )}
    </div>
  )
}

export function NetworkRows({ list, empty, noApi }: { list: List; empty: string; noApi: string }) {
  const { network, filter, rows, selected, setSelected } = list
  return (
    <div className="scroll">
      <table>
        <tbody>
          {rows.map((entry) => (
            <tr
              key={entry.id}
              className={failed(entry) ? 'failed' : undefined}
              aria-selected={entry.id === selected}
              onClick={() => setSelected(entry.id === selected ? null : entry.id)}
            >
              <td className="method">{entry.method}</td>
              <td className="status-code">{entry.status ?? (entry.error ? 'Falhou' : '...')}</td>
              <td className="url" title={entry.url}>
                {shortUrl(entry.url)}
              </td>
              <td className="kind">{entry.simulated ? 'Simulada' : entry.interrupted ? 'Interrompida' : entry.type}</td>
              <td className="time">{entry.durationMs === null ? '' : `${entry.durationMs} ms`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && (
        <p className="hint">
          {network.length === 0
            ? empty
            : filter.api && !network.some(isApi)
              ? noApi
              : 'Nenhuma requisição com estes filtros.'}
        </p>
      )}
    </div>
  )
}

export function Counter({ shown, total }: { shown: number; total: number }) {
  return (
      <span className="count" role="status">
        {shown} de {total}
      </span>
  )
}

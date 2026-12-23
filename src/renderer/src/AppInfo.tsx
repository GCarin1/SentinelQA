import { CircleDot, MapPlus, Network, ScanEye, Tags } from 'lucide-react'
import type { AndroidApp } from '../../shared/android'

interface Props {
  app: AndroidApp
  hasMap: boolean
  openMap: () => void
  startMap: () => void
  open: (panel: 'apis' | 'tags' | 'acessibilidade') => void
  /** Null enquanto o celular está ocupado. */
  record: (() => void) | null
}

export function AppInfo({ app, hasMap, openMap, startMap, open, record }: Props) {
  return (
    <aside className="report scroll" aria-label="Aplicativo">
      <header className="row">
        <h2>Aplicativo</h2>
      </header>
      <dl className="facts">
        <div>
          <dt>Pacote</dt>
          <dd>{app.package}</dd>
        </div>
        <div>
          <dt>Versão</dt>
          <dd>{app.version || 'Não informada'}</dd>
        </div>
      </dl>
      <div className="suggestion">
        <h3>Gravar um teste</h3>
        <p>
          O aplicativo abre do começo, e o que você fizer na imagem do celular vira um teste. Depois, reexecute quando quiser, sem usar IA.
        </p>
        <div className="row wrap">
          <button className="primary" disabled={!record} onClick={() => record?.()}>
            <CircleDot size={15} aria-hidden /> Começar a gravar
          </button>
        </div>
      </div>
      <div className="suggestion">
        <h3>Mapear as telas</h3>
        <p>
          Navegue pelo aplicativo, aqui ou no celular. Cada tela entra na lista com a imagem, os elementos, os identificadores e os XPaths.
        </p>
        <div className="row wrap">
          <button disabled={!record} onClick={startMap}>
            <MapPlus size={15} aria-hidden /> {hasMap ? 'Começar outro mapa' : 'Começar o mapa'}
          </button>
          {hasMap && (
            <button className="link" onClick={openMap}>
              Ver o mapa atual
            </button>
          )}
        </div>
      </div>
      <div className="suggestion">
        <h3>Analisar o aplicativo</h3>
        <p>Veja as chamadas de API e os eventos do Google Analytics que ele envia, e procure problemas de acessibilidade na tela aberta.</p>
        <div className="row wrap">
          <button onClick={() => open('apis')}>
            <Network size={15} aria-hidden /> APIs
          </button>
          <button onClick={() => open('tags')}>
            <Tags size={15} aria-hidden /> Tags
          </button>
          <button onClick={() => open('acessibilidade')}>
            <ScanEye size={15} aria-hidden /> Acessibilidade
          </button>
        </div>
      </div>
      <details>
        <summary>O que não dá para ver aqui</summary>
        <div className="hint">
          <p>Telas que o aplicativo protege ficam pretas.</p>
          <p>Dentro de páginas web do aplicativo, alguns elementos podem faltar.</p>
        </div>
      </details>
      <details>
        <summary>Segurança da conexão</summary>
        <div className="hint">
          <p>Enquanto o celular está conectado, o auxiliar aceita comandos também pela rede dele. Use uma rede Wi-Fi de confiança.</p>
          <p>O auxiliar para um minuto depois que você sai desta página, ou quando fecha o SentinelQA.</p>
        </div>
      </details>
    </aside>
  )
}

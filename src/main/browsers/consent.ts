import { BrowserWindow, dialog, type BaseWindow, type Certificate, type Session, type WebContents, type WindowOpenHandlerResponse } from 'electron'

/** O que o site pode pedir à pessoa. O que não está aqui é sempre negado. */
const PERMISSIONS: Record<string, string> = {
  geolocation: 'saber a sua localização',
  'geolocation-approximate': 'saber a sua localização aproximada',
  notifications: 'mostrar notificações',
  'clipboard-read': 'ler o que você copiou',
  'storage-access': 'usar os cookies dele dentro desta página, o que alguns logins exigem',
  'top-level-storage-access': 'usar os cookies dele dentro desta página, o que alguns logins exigem',
  'local-network-access': 'acessar endereços da rede local',
  'local-network': 'acessar endereços da rede local',
  'loopback-network': 'acessar programas neste computador',
  openExternal: 'abrir outro programa neste computador',
}

const MEDIA = { audio: 'usar o seu microfone', video: 'usar a sua câmera' }

export const originOf = (url: string): string => {
  const parsed = URL.parse(url)
  return parsed && /^https?:$/.test(parsed.protocol) ? parsed.origin : ''
}

/** O que o site quer fazer, em português, ou null quando não é algo que se pergunte. */
export function wish(permission: string, media: readonly string[] = []): string | null {
  if (permission === 'media') return media.map((type) => MEDIA[type as keyof typeof MEDIA]).filter(Boolean).join(' e ') || null
  return Object.hasOwn(PERMISSIONS, permission) ? PERMISSIONS[permission]! : null
}

const day = (seconds: number) => new Date(seconds * 1000).toLocaleDateString('pt-BR')
/** Poucos o bastante para caber em um diálogo do Windows. */
const MAX_CERTIFICATES = 8

/**
 * Pergunta à pessoa o que um navegador comum perguntaria. As respostas ficam na memória e valem até fechar o aplicativo.
 * Sem ninguém olhando, como em um teste agendado, vale só o que ela já respondeu.
 */
export class Consent {
  private answers = new Map<string, Promise<boolean>>()
  private certificates = new Map<string, Promise<string | null>>()
  private popups = new Set<BrowserWindow>()

  constructor(
    private window: BaseWindow,
    private attended: () => boolean,
  ) {}

  /** Uma pergunta igual ainda aberta, ou já respondida, não se repete. */
  private once<T>(answers: Map<string, Promise<T>>, key: string, ask: () => Promise<T>): Promise<T> | null {
    const known = answers.get(key)
    if (known || !this.attended()) return known ?? null
    const answer = ask()
    answers.set(key, answer)
    answer.catch(() => answers.delete(key))
    return answer
  }

  async allows(origin: string, what: string): Promise<boolean> {
    const answer = this.once(this.answers, `${origin} ${what}`, async () => {
      const { response } = await dialog.showMessageBox(this.window, {
        type: 'question',
        title: 'Permissão do site',
        message: `${origin} quer ${what}.`,
        detail: 'A escolha vale para este site até você fechar o SentinelQA.',
        buttons: ['Bloquear', 'Permitir'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      })
      return response === 1
    })
    return (await answer) ?? false
  }

  async certificate(host: string, list: Certificate[]): Promise<Certificate | undefined> {
    const answer = this.once(this.certificates, host, async () => {
      const shown = list.slice(0, MAX_CERTIFICATES)
      const { response } = await dialog.showMessageBox(this.window, {
        type: 'question',
        title: 'Certificado',
        message: `${host} pede um certificado para identificar você.`,
        detail: `${shown.map((item, index) => `${index + 1}. ${item.subjectName}, emitido por ${item.issuerName}, válido até ${day(item.validExpiry)}`).join('\n')}\n\nA escolha vale até você fechar o SentinelQA.`,
        buttons: [...shown.map(({ subjectName }, index) => `${index + 1}. ${subjectName.slice(0, 60)}`), 'Não enviar'],
        defaultId: shown.length,
        cancelId: shown.length,
      })
      return shown[response]?.fingerprint ?? null
    })
    // Sem ninguém para escolher, vale o primeiro, como o Chromium do aplicativo sempre fez.
    if (!answer) return list[0]
    const chosen = await answer
    return list.find(({ fingerprint }) => fingerprint === chosen)
  }

  guard(session: Session): void {
    session.setPermissionRequestHandler((_wc, permission, callback, details) => {
      const origin = originOf(details.requestingUrl)
      const what = wish(permission, 'mediaTypes' in details ? details.mediaTypes : undefined)
      if (!origin || !what) return callback(false)
      this.allows(origin, what).then(callback, () => callback(false))
    })
  }

  watch(contents: WebContents): void {
    contents.on('select-client-certificate', (event, url, list, callback) => {
      event.preventDefault()
      const send = callback as (certificate?: Certificate) => void
      this.certificate(URL.parse(url)?.host ?? url, list).then(send, () => send())
    })
  }

  /** Janela de login do próprio site, com a sessão dele. O endereço fica no título: a pessoa precisa saber onde digita a senha. */
  popup(contents: WebContents, session: Session): WindowOpenHandlerResponse {
    contents.once('did-create-window', (child) => {
      this.popups.add(child)
      child.on('closed', () => this.popups.delete(child))
      child.removeMenu()
      const inside = child.webContents
      const title = () => child.setTitle(`${originOf(inside.getURL()) || 'Abrindo'} - ${inside.getTitle()}`)
      child.on('page-title-updated', (event) => {
        event.preventDefault()
        title()
      })
      inside.on('did-navigate', title)
      inside.on('will-navigate', (event) => {
        if (!/^(https?:|about:blank)/i.test(event.url)) event.preventDefault()
      })
      this.watch(inside)
      inside.setWindowOpenHandler(({ url }) => (/^(https?:|about:blank)/i.test(url) ? this.popup(inside, session) : { action: 'deny' }))
    })
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        parent: this.window,
        autoHideMenuBar: true,
        backgroundColor: '#ffffff',
        webPreferences: { session, sandbox: true, contextIsolation: true, nodeIntegration: false, preload: undefined },
      },
    }
  }

  /** O agente volta a conduzir: uma janela esquecida aberta ficaria sem uso. */
  closePopups(): void {
    for (const popup of this.popups) popup.close()
  }
}

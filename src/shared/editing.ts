import { MAX_PAGE_SECONDS, TIME_METRICS } from './page-time'
import { isPackage } from './android'
import { checkName, secretHeader } from './data'
import { callMethod, expandSteps, type Method } from './methods'
import { isFileName, isGenerated, MAX_FILE_KB } from './test-file'
import { pathParts } from './response'
import { checkSimulation } from './simulate'
import { checkAccepted, PROBLEM_LEVELS } from './problems'
import { WCAG_LEVELS } from './accessibility'
import { isAppStep, worksInApp, type LeafStep, type Step } from './steps'

const filled = (value: string | undefined): string | undefined => (value?.trim() ? value : undefined)

/** Confere um teste editado à mão e devolve os passos prontos para salvar, ou diz qual passo tem problema. */
export function checkSteps(steps: Step[], methods: Method[] = []): Step[] {
  const called = steps.map((step, index) => {
    if (step.action !== 'usar') return checkLeaf(step, index)
    try {
      // O método pode ter ganhado ou perdido parâmetros desde que o teste foi salvo.
      return callMethod(methods, step.method, step.values)
    } catch (error) {
      throw new Error(`Passo ${index + 1}: ${(error as Error).message}`)
    }
  })
  const { steps: all } = expandSteps(called, methods)
  checkDrags(called)
  // Uma simulação pode vir antes, para valer já no carregamento da página.
  const first = all.findIndex(({ action }) => action !== 'simular')
  if (all.some(isAppStep)) {
    if (all[0]?.action !== 'abrir-app') throw new Error('O primeiro passo precisa abrir o aplicativo.')
    if (all.length < 2) throw new Error('O teste precisa de ao menos um passo depois de abrir o aplicativo.')
    const wrong = called.findIndex((step) => !expandSteps([step], methods).steps.every(worksInApp))
    if (wrong >= 0) throw new Error(`Passo ${wrong + 1}: não funciona em um teste de aplicativo.`)
    return called
  }
  // Um teste só de API não precisa de uma página.
  if (all.length && all.every(({ action }) => action === 'requisicao')) {
    const relative = called.findIndex((step) => expandSteps([step], methods).steps.some((leaf) => leaf.action === 'requisicao' && !/^https?:\/\//i.test(leaf.url)))
    if (relative >= 0) throw new Error(`Passo ${relative + 1}: sem abrir uma página antes, informe o endereço completo da requisição, com http ou https.`)
    return called
  }
  if (all[first]?.action !== 'abrir') throw new Error('O primeiro passo precisa abrir um endereço.')
  if (all.length - first < 2) throw new Error('O teste precisa de ao menos um passo depois de abrir o endereço.')
  return called
}

/** O que foi pego precisa ser solto no passo seguinte: outra ação no meio o soltaria em qualquer lugar. */
export function checkDrags(steps: Step[]): void {
  for (const [index, { action }] of steps.entries()) {
    if (action === 'arrastar' && steps[index + 1]?.action !== 'soltar') throw new Error(`Passo ${index + 1}: o passo seguinte precisa dizer onde soltar.`)
    if (action === 'soltar' && steps[index - 1]?.action !== 'arrastar') throw new Error(`Passo ${index + 1}: para soltar, o passo anterior precisa arrastar.`)
  }
}

/** Confere um passo, com o número que ele tem na lista. */
export function checkLeaf(step: LeafStep, index: number): LeafStep {
  const fail = (reason: string) => new Error(`Passo ${index + 1}: ${reason}`)
  if ('target' in step && !step.target.selectors.length) throw fail('escolha o elemento.')
  switch (step.action) {
    case 'abrir': {
      const url = step.url.trim()
      if (!/^https?:\/\//i.test(url) || !URL.canParse(url)) throw fail('informe um endereço completo, com http ou https.')
      return { ...step, url }
    }
    case 'abrir-app': {
      const app = step.app.trim()
      if (!isPackage(app)) throw fail('informe o pacote do aplicativo, como br.com.exemplo.loja.')
      return { ...step, app }
    }
    case 'enviar-arquivo': {
      const { content, ...rest } = step
      const name = step.name.trim()
      // Um dado pode dar o nome. O que ele vale é conferido na execução.
      if (!isFileName(name.replace(/<[^<>]+>/g, 'dado'))) throw fail('informe o nome do arquivo com a extensão, como nota.pdf.')
      if (!Number.isFinite(step.size) || step.size < 0 || step.size > MAX_FILE_KB) throw fail(`o tamanho do arquivo vai de 0 a ${MAX_FILE_KB.toLocaleString('pt-BR')} KB.`)
      return { ...rest, name, ...(content && !isGenerated(name) ? { content } : {}) }
    }
    case 'ver-texto':
    case 'nao-ver-texto':
    case 'ver-url':
    case 'ver-valor':
      // Um texto vazio está em qualquer página: a verificação passaria sempre.
      if (!step.value.trim()) throw fail('informe o texto.')
      return step
    case 'requisicao': {
      const url = step.url.trim()
      if (!url || !URL.canParse(url, 'http://base.exemplo')) throw fail('informe o endereço da requisição.')
      if (!Number.isInteger(step.status) || step.status < 100 || step.status > 599) throw fail('o status esperado vai de 100 a 599.')
      const { body, contains, headers: written = {}, fields: listed = [], save: chosen = [], ...rest } = step
      const headers = Object.fromEntries(Object.entries(written).map(([name, value]) => [name.trim(), value.trim()]))
      for (const [name, value] of Object.entries(headers)) {
        if (!/^[\w!#$%&'*+.^`|~-]+$/.test(name)) throw fail(`o cabeçalho ${name || 'sem nome'} não é válido.`)
        if (/[\r\n]/.test(value) || !(secretHeader(name, value)?.secret ?? value)) throw fail(`informe o valor do cabeçalho ${name}, em uma linha.`)
      }
      const fields = listed.map(({ path, value }) => ({ path: path.trim(), value }))
      for (const { path } of fields) if (!pathParts(path)) throw fail(`o campo ${path || 'sem nome'} não é um caminho válido. Escreva como pedido.itens[0].nome.`)
      const save = chosen.map(({ name, path }) => {
        try {
          return { name: checkName(name), path: path.trim() }
        } catch {
          throw fail('dê um nome, sem < > | nem aspas, a cada valor guardado da resposta.')
        }
      })
      for (const { name, path } of save) {
        if (!pathParts(path)) throw fail(`informe o campo da resposta que vira <${name}>, como pedido.id.`)
        if (save.filter((item) => item.name === name).length > 1) throw fail(`o nome ${name} guarda dois valores.`)
      }
      const kept = { body: filled(body), contains: filled(contains) }
      return {
        ...rest,
        url,
        ...(Object.keys(headers).length ? { headers } : {}),
        ...(kept.body ? { body: kept.body } : {}),
        ...(kept.contains ? { contains: kept.contains } : {}),
        ...(fields.length ? { fields } : {}),
        ...(save.length ? { save } : {}),
      }
    }
    case 'ver-evento': {
      const event = step.event.trim()
      if (!/^[A-Za-z][\w-]{0,99}$/.test(event)) throw fail('informe o nome do evento, como purchase.')
      const params = (step.params ?? []).map(({ path, value }) => ({ path: path.trim(), value: value.trim() }))
      for (const { path, value } of params) {
        if (!/^(?:items\[\d+\]\.|user\.)?[\w.-]+$/.test(path)) throw fail(`o parâmetro ${path || 'sem nome'} não é válido. Escreva como currency ou items[0].item_name.`)
        if (!value) throw fail(`informe o valor de ${path}, ou * para aceitar qualquer um.`)
      }
      return { action: 'ver-evento', event, ...(params.length ? { params } : {}) }
    }
    case 'simular':
      try {
        return { action: 'simular', ...checkSimulation(step) }
      } catch (error) {
        throw fail((error as Error).message)
      }
    case 'ver-tela': {
      const name = step.name.trim()
      const ignore = (step.ignore ?? []).map((selector) => selector.trim()).filter(Boolean)
      if (!name) throw fail('dê um nome à tela.')
      if (!(step.tolerance >= 0 && step.tolerance <= 100)) throw fail('a diferença aceita vai de 0 a 100%.')
      return { action: 'ver-tela', name, tolerance: step.tolerance, ...(ignore.length ? { ignore } : {}) }
    }
    case 'ver-acessibilidade': {
      const { accepted = [], ...rest } = step
      if (!WCAG_LEVELS.includes(step.level)) throw fail('escolha o nível A ou AA.')
      if (!PROBLEM_LEVELS.includes(step.impact)) throw fail('escolha a gravidade.')
      return { ...rest, ...(accepted.length ? { accepted: accepted.map((item) => checkAccepted(item)) } : {}) }
    }
    case 'ver-tempo':
      if (!TIME_METRICS.includes(step.metric)) throw fail('escolha o que medir.')
      if (!(step.limit > 0 && step.limit <= MAX_PAGE_SECONDS)) throw fail(`o limite de tempo vai até ${MAX_PAGE_SECONDS} segundos.`)
      return step
    case 'ver-seguranca': {
      const { accepted = [] } = step
      if (!PROBLEM_LEVELS.includes(step.impact)) throw fail('escolha a gravidade.')
      return { action: 'ver-seguranca', impact: step.impact, ...(accepted.length ? { accepted: accepted.map((item) => checkAccepted(item)) } : {}) }
    }
    default:
      return step
  }
}

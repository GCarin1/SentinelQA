import { createServer, type Server } from 'node:http'
import type { Store } from '../src/main/store'
import type { ProjectContent } from '../src/shared/project'
import type { Step } from '../src/shared/steps'

/** Loja pequena com o que muda de uma ferramenta para outra: componente web, lista, texto em maiúsculas, sessão e resposta demorada. */
const PAGE = `<!doctype html><html lang="pt"><meta charset="utf-8"><title>Loja</title><body>
<h1 style="text-transform:uppercase">Pedidos</h1><p style="display:none">Erro ao salvar</p>
<form id="entrar"><label>Usuário <input name="usuario"></label><label>Senha <input type="password" name="senha"></label><button>Entrar</button></form>
<p id="quem" role="status"></p>
<nav aria-label="Topo"><button type="button">Ajuda</button></nav><nav aria-label="Rodapé"><button type="button" onclick="aviso.textContent='Ajuda do rodapé'">Ajuda</button></nav>
<p id="aviso"></p>
<label>Tamanho <select id="tamanho"><option value="">Escolha</option><option value="p">Pequeno</option><option value="g">Grande</option></select></label>
<label>Entrega <input type="date" id="entrega"></label><button disabled>Pagar</button>
<label>E-mail <input type="email" id="email" aria-invalid="false" oninput="this.setAttribute('aria-invalid', String(!this.value.includes('@')))"></label>
<div class="conta" id="conta"><b>Conta</b><button id="sair" onclick="aviso.textContent='Saiu'">Sair</button></div>
<div id="linha" ondblclick="aviso.textContent='Editando'">Linha 1</div>
<div id="cartao" draggable="true" ondragstart="event.dataTransfer.setData('text', 'Cartão')">Cartão</div>
<div id="feito" style="height:60px" ondragover="event.preventDefault()" ondrop="event.preventDefault(); aviso.textContent=event.dataTransfer.getData('text')+' entregue'">Feito</div>
<div id="peca" style="user-select:none" onmousedown="this.presa=1">Peça</div>
<div id="caixa" style="height:60px" onmouseup="if(peca.presa) aviso.textContent='Peça guardada'">Caixa</div>
<button id="anexar" type="button" onclick="arquivo.click()">Anexar nota</button><input id="arquivo" type="file" hidden onchange="aviso.textContent='Recebido '+this.files[0].name+' '+this.files[0].size">
<style>.conta button{display:none}.conta:hover button{display:inline}</style>
<label>Busca <input id="busca" onkeydown="if(event.key==='Enter') aviso.textContent='Busca por '+this.value"></label>
<x-cartao></x-cartao><button type="button" id="total">Calcular</button><p id="soma"></p><a href="/carrinho?item=1">Carrinho</a>
<script>
const $ = (id) => document.getElementById(id), aviso = $('aviso')
document.querySelector('x-cartao').attachShadow({ mode: 'open' }).innerHTML = '<button>Guardar item</button><p></p>'
const parte = document.querySelector('x-cartao').shadowRoot
parte.querySelector('button').onclick = () => { parte.querySelector('p').textContent = 'Item guardado' }
$('entrar').onsubmit = async (e) => { e.preventDefault(); const r = await fetch('/api/entrar', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); $('quem').textContent = r.ok ? 'Olá, ' + (await r.json()).nome : 'Senha inválida' }
$('total').onclick = () => fetch('/api/total').then((r) => r.json()).then((d) => { $('soma').textContent = 'Total ' + d.total }, () => { $('soma').textContent = 'Sem conexão' })
</script></body></html>`

export const PASSWORD = 'Fecho#{1}"$x\\7'
export const PORT = 4599
const SITE = `http://127.0.0.1:${PORT}`

export const startShop = (): Promise<Server> =>
  new Promise((resolve) => {
    const server = createServer((request, response) => {
      const send = (status: number, body: string, headers = {}) => void response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...headers }).end(body)
      let text = ''
      request.on('data', (part) => (text += part)).on('end', () => {
        try {
          if (text) JSON.parse(text)
        } catch {
          return send(400, '{}')
        }
        if (request.url === '/api/entrar') {
          const { usuario, senha } = JSON.parse(text)
          if (senha !== PASSWORD) return send(401, '{}')
          return void setTimeout(() => send(200, JSON.stringify({ nome: usuario }), { 'set-cookie': 'sessao=abc; HttpOnly; Path=/' }), 300)
        }
        if (request.url === '/api/total') return send(200, '{"total":30}')
        if (request.url === '/api/pedidos') {
          const known = request.headers.cookie?.includes('sessao=abc')
          return send(known ? 201 : 403, JSON.stringify({ itens: [{ nome: JSON.parse(text).nome, ativo: true, nota: null }], preco: 10 }))
        }
        send(200, PAGE, { 'content-type': 'text/html; charset=utf-8' })
      })
    })
    server.listen(PORT, '127.0.0.1', () => resolve(server))
  })

/** Projeto que entra no sistema antes de cada teste, por um fluxo que termina no clique. */
export const shopWithLogin = (): ProjectContent => ({
  id: 'loja', name: 'Loja', screens: [], suites: [], data: [{ name: 'SENHA', value: PASSWORD, secret: true }],
  environments: [{ name: 'Local', site: SITE, api: '' }],
  methods: [{ uid: 'e', name: 'Entrar', params: ['senha'], steps: [open, { action: 'preencher', target: at('rotulo=Usuário'), value: 'Joana' }, { action: 'preencher', target: at('rotulo=Senha'), value: '<senha>', secret: true }, { action: 'clicar', target: at('papel=button|Entrar') }] }],
  login: { method: 'Entrar', values: { senha: PASSWORD } },
  tests: [{ uid: 't', feature: 'Compra', name: 'Pede com a sessão aberta', viewport: null, createdAt: '2026-01-01', steps: [open, { action: 'requisicao', method: 'POST', url: `${SITE}/api/pedidos`, body: '{"nome":"Joana"}', status: 201 }] }],
})

const at = (selector: string) => ({ label: 'Alvo', selectors: [selector] })
const open = { action: 'abrir' as const, url: `${SITE}/` }

export function fillShop(store: Store): void {
  store.saveSettings({
    environments: [{ name: 'Local', site: SITE, api: '', data: [{ name: 'cliente', value: 'Ana "Souza"', secret: false }, { name: 'SENHA_ANTIGA', value: 'nao-usada-91', secret: true }] }],
    data: [{ name: 'SENHA', value: PASSWORD, secret: true }],
  })
  store.addMethod({
    name: 'Entrar no sistema',
    params: ['Usuário', 'senha'],
    steps: [
      { action: 'preencher', target: at('rotulo=Usuário'), value: '<Usuário>' },
      { action: 'preencher', target: at('rotulo=Senha'), value: '<senha>', secret: true },
      { action: 'clicar', target: at('papel=button|Entrar') },
      { action: 'ver-valor', target: at('#quem'), value: 'olá, <Usuário>' },
    ],
  })
  const login: Step = { action: 'usar', method: 'Entrar no sistema', values: { Usuário: '<cliente>', senha: PASSWORD }, secret: ['senha'] }
  const add = (name: string, steps: Step[], more = {}) => store.addTest({ feature: 'Compra', name, steps, viewport: null, ...more })
  add('Entra e cria um pedido', [
    open, login,
    { action: 'requisicao', method: 'POST', url: `${SITE}/api/pedidos`, headers: { 'X-Origem': 'teste' }, body: '{"nome":"<cliente>"}', status: 201, contains: 'Souza', fields: [{ path: 'itens[0].nome', value: '<cliente>' }, { path: 'itens[0].ativo', value: 'true' }, { path: 'itens[0].nota', value: 'null' }, { path: 'preco', value: '10' }] },
  ], { tags: ['Fumaça'], viewport: { width: 390, height: 700 } })
  add('Usa a tela', [
    open,
    { action: 'ver-texto', value: 'pedidos' },
    { action: 'nao-ver-texto', value: 'Erro ao salvar' },
    { action: 'clicar', target: at('dentro=papel=navigation|Rodapé >> papel=button|Ajuda') },
    { action: 'ver-texto', value: 'Ajuda do rodapé' },
    { action: 'selecionar', target: at('#tamanho'), value: 'Grande' },
    { action: 'ver-valor', target: at('#tamanho'), value: 'grande' },
    { action: 'selecionar', target: at('#tamanho'), value: '' },
    { action: 'preencher', target: at('#entrega'), value: '2026-12-24' },
    { action: 'ver-valor', target: at('#entrega'), value: '2026-12-24' },
    { action: 'ver-estado', target: at('papel=button|Pagar'), state: 'desabilitado' },
    { action: 'ver-estado', target: at('papel=button|Calcular'), state: 'habilitado' },
    { action: 'preencher', target: at('#email'), value: 'ana' },
    { action: 'ver-estado', target: at('#email'), state: 'recusado' },
    { action: 'preencher', target: at('rotulo=Busca'), value: 'valor=  ${a} #{b} {c} \\d "x"' },
    { action: 'tecla', value: 'Enter' },
    { action: 'ver-valor', target: at('rotulo=Busca'), value: '${a} #{b} {c} \\d "x"' },
    { action: 'ver-texto', value: 'Busca por valor=' },
    { action: 'clicar', target: at('texto=|Guardar item') },
    { action: 'ver-texto', value: 'Item guardado' },
    { action: 'clicar', target: at('papel=link|Carrinho') },
    { action: 'ver-url', value: '/carrinho?item=1' },
    { action: 'voltar' },
    { action: 'recarregar' },
    { action: 'ver-elemento', target: at('papel=heading|Pedidos') },
  ])
  add('Busca por produto', [
    open,
    { action: 'preencher', target: at('rotulo=Busca'), value: '<produto>' },
    { action: 'tecla', value: 'Enter' },
    { action: 'ver-texto', value: 'Busca por <produto>' },
  ], { examples: { columns: ['produto', 'nota extra'], rows: [['Camiseta "azul"', ''], ["Copo d'água <cliente>", '# 2']] } })
  add('Pede o que está na tabela', [
    open,
    { action: 'preencher', target: at('rotulo=Usuário'), value: 'Ana' },
    { action: 'preencher', target: at('rotulo=Senha'), value: PASSWORD, secret: true },
    { action: 'clicar', target: at('papel=button|Entrar') },
    { action: 'ver-texto', value: 'Olá, Ana' },
    { action: 'requisicao', method: 'POST', url: `${SITE}/api/pedidos`, body: '{"nome":"<item>"}', status: 201, fields: [{ path: 'itens[0].nome', value: '<item>' }] },
  ], { examples: { columns: ['item'], rows: [['Copo de "vidro" \\ 200 ml'], ['Prato <cliente>']] } })
  add('Usa o mouse', [
    open,
    { action: 'passar-mouse', target: at('#conta') },
    { action: 'clicar', target: at('#sair') },
    { action: 'ver-texto', value: 'Saiu' },
    { action: 'duplo-clique', target: at('#linha') },
    { action: 'ver-texto', value: 'Editando' },
    { action: 'arrastar', target: at('#cartao') },
    { action: 'soltar', target: at('#feito') },
    { action: 'ver-texto', value: 'Cartão entregue' },
    { action: 'arrastar', target: at('#peca') },
    { action: 'soltar', target: at('#caixa') },
    { action: 'ver-texto', value: 'Peça guardada' },
  ])
  add('Mede o tempo da página', [open, { action: 'ver-tempo', metric: 'conteudo', limit: 30 }, { action: 'ver-tempo', metric: 'carregamento', limit: 30 }, { action: 'ver-tempo', metric: 'servidor', limit: 30.5 }])
  add('Envia arquivos', [
    open,
    { action: 'enviar-arquivo', target: at('#anexar'), name: 'nota.pdf', size: 20 },
    { action: 'ver-texto', value: 'Recebido nota.pdf 20480' },
    { action: 'enviar-arquivo', target: at('#anexar'), name: 'lista.csv', size: 0, content: 'nome;valor\nAna;"1"' },
    { action: 'ver-texto', value: 'Recebido lista.csv 18' },
  ])
  // Sem página aberta, só a API responde.
  add('Confere só a API', [{ action: 'requisicao', method: 'POST', url: `${SITE}/api/pedidos`, body: '{"nome":"Lápis"}', status: 403, fields: [{ path: 'itens[0].nome', value: 'Lápis' }] }])
  add('Usa o item do pedido criado', [
    open,
    { action: 'preencher', target: at('rotulo=Usuário'), value: 'Ana' },
    { action: 'preencher', target: at('rotulo=Senha'), value: PASSWORD, secret: true },
    { action: 'clicar', target: at('papel=button|Entrar') },
    { action: 'ver-texto', value: 'Olá, Ana' },
    { action: 'requisicao', method: 'POST', url: `${SITE}/api/pedidos`, body: '{"nome":"Copo \\"novo\\""}', status: 201, save: [{ name: 'item criado', path: 'itens[0].nome' }, { name: 'total', path: 'preco' }] },
    { action: 'requisicao', method: 'POST', url: `${SITE}/api/pedidos`, body: '{"nome":"<item criado>"}', status: 201, fields: [{ path: 'itens[0].nome', value: '<item criado>' }, { path: 'preco', value: '<total>' }] },
    { action: 'preencher', target: at('rotulo=Busca'), value: '<item criado>' },
    { action: 'tecla', value: 'Enter' },
    { action: 'ver-texto', value: 'Busca por <item criado>' },
  ])
  add('Mostra a falta de conexão', [
    open,
    { action: 'simular', method: 'GET', url: '/api/total', effect: 'resposta', status: 200, body: '{"total":99}' },
    { action: 'clicar', target: at('#total') },
    { action: 'ver-texto', value: 'Total 99' },
    { action: 'parar-simulacao' },
    { action: 'clicar', target: at('#total') },
    { action: 'ver-texto', value: 'Total 30' },
    { action: 'simular', method: '', url: '/api/total', effect: 'sem-conexao' },
    { action: 'clicar', target: at('#total') },
    { action: 'ver-texto', value: 'Sem conexão' },
  ])
  add('Compara a tela', [open, { action: 'ver-tela', name: 'inicio', tolerance: 1 }])
  // Estes falham de propósito: a exportação não pode transformar uma falha em sucesso.
  add('Falha com texto escondido', [open, { action: 'ver-texto', value: 'Erro ao salvar' }])
  add('Falha com texto presente', [open, { action: 'nao-ver-texto', value: 'PEDIDOS' }])
  add('Falha com status', [open, { action: 'requisicao', method: 'POST', url: `${SITE}/api/pedidos`, body: '{"nome":"x"}', status: 201 }])
  add('Falha com valor', [open, { action: 'ver-valor', target: at('#tamanho'), value: 'Grande' }])
  add('Abre o aplicativo', [{ action: 'abrir-app', app: 'com.loja' }])
}

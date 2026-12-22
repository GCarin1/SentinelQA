/** Página com componentes web: aninhados, repetidos, com conteúdo encaixado e um fechado. */
export const COMPONENTS = `<!doctype html><title>Componentes</title><style>x-fechado{display:block;width:200px;height:30px;background:#ddd}</style>
<h1>Cadastro</h1>
<x-campo id="nome" rotulo="Nome"></x-campo>
<x-campo id="senha" rotulo="Senha" tipo="password"></x-campo>
<x-campo id="codigo" rotulo="Código"></x-campo>
<x-form></x-form>
<x-linha></x-linha><x-linha></x-linha>
<x-fechado></x-fechado>
<script>
  const define = (name, html, setup, mode = 'open') => customElements.define(name, class extends HTMLElement {
    connectedCallback() { if (this.pronto) return; this.pronto = true; const root = this.attachShadow({ mode }); root.innerHTML = html(this); if (setup) setup(root, this) }
  })
  define('x-campo', (el) => '<style>label{display:block}</style><label>' + el.getAttribute('rotulo') + ' <input type="' + (el.getAttribute('tipo') || 'text') + '"></label>')
  define('x-botao', () => '<style>button{text-transform:uppercase}</style><button><slot></slot></button>')
  define('x-form', () => '<section><select aria-label="Perfil"><option>Cliente</option><option>Gerente</option></select><div contenteditable="true" aria-label="Nota" role="textbox" style="height:20px"></div>' +
    '<input aria-label="Cidade"><input aria-label="Bairro"><x-botao>Salvar cadastro</x-botao><p id="saida"></p></section>', (root) => {
    root.querySelector('x-botao').onclick = () => {
      const valor = (id) => document.getElementById(id).shadowRoot.querySelector('input').value
      root.querySelector('#saida').textContent = ['Salvo', valor('nome'), valor('senha').length, root.querySelector('select').value, root.querySelector('[aria-label=Cidade]').value, root.querySelector('[aria-label=Bairro]').value].join(' ')
    }
  })
  define('x-linha', () => '<div><button>Excluir</button></div>')
  define('x-fechado', () => '<input aria-label="Oculto" style="width:180px">', null, 'closed')
</script>`

"""Conferências que leem a tela como o SentinelQA, com o Playwright. Gerado pelo SentinelQA."""
import re
import time
from pathlib import Path

from playwright.sync_api import Error, Locator, Page

from apoio.dados import ESPERA, arquivo, com_tipo, conferir_tempo, conferir_resposta

_SCRIPT = (Path(__file__).parent / "pagina.js").read_text(encoding="utf-8")


class Pagina:
    def __init__(self, page: Page):
        self.page = page

    def _js(self, nome: str, valor=None):
        return self.page.evaluate(f"(valor) => ({_SCRIPT}).{nome}(valor)", valor)

    def _esperar(self, condicao, mensagem) -> None:
        fim = time.monotonic() + ESPERA
        while True:
            try:
                if condicao():
                    return
            except Error:
                # A página pode estar trocando no meio de uma tentativa.
                pass
            assert time.monotonic() < fim, mensagem() if callable(mensagem) else mensagem
            self.page.wait_for_timeout(200)

    def _marcar(self, elemento: Locator) -> bool:
        elemento.evaluate("(el) => { window.__sentinelTarget = el }", timeout=1000)
        return True

    def enviar_arquivo(self, elemento: Locator, nome: str, kb: float = 0, texto: str = "", base64: str = "") -> None:
        self._marcar(elemento)
        assert self._js("arquivo") == "pronto", "Não há um campo de arquivo ligado a este elemento."
        self.page.evaluate_handle("window.__sentinelTarget").as_element().set_input_files(arquivo(nome, kb, texto, base64))

    def arrastar(self, elemento: Locator) -> None:
        elemento.hover()
        self.page.mouse.down()

    def soltar(self, elemento: Locator) -> None:
        # Duas vezes: a página só reconhece o arrasto depois de o mouse andar. O item arrastado pode cobrir o destino.
        elemento.hover(force=True)
        elemento.hover(force=True)
        self.page.mouse.up()

    def ver_texto(self, conteudo: str) -> None:
        self._esperar(lambda: self._js("temTexto", conteudo), f'O texto "{conteudo}" não apareceu na página.')

    def nao_ver_texto(self, conteudo: str) -> None:
        # A ausência só vale depois que a página terminou de carregar.
        try:
            self.page.wait_for_load_state("networkidle", timeout=5000)
        except Error:
            pass
        self._esperar(lambda: not self._js("temTexto", conteudo), f'O texto "{conteudo}" apareceu na página.')

    def ver_valor(self, elemento: Locator, valor: str) -> None:
        self._esperar(lambda: self._marcar(elemento) and self._js("temValor", valor), f'O elemento não mostra "{valor}".')

    def ver_recusado(self, elemento: Locator) -> None:
        self._esperar(lambda: self._marcar(elemento) and self._js("recusado"), "O campo não foi marcado como inválido.")

    def esperar_entrada(self) -> None:
        """O login termina em uma ação: espera a resposta do sistema, sem exigir uma tela conhecida."""

        def estado() -> str:
            return self.page.url + str(self.page.context.storage_state())

        antes = estado()
        for _ in range(25):
            if estado() != antes:
                break
            self.page.wait_for_timeout(200)
        self.page.wait_for_load_state("networkidle")

    def ver_tempo(self, medida: str, limite: float) -> None:
        self.page.wait_for_load_state("networkidle")
        conferir_tempo(self._js("tempo", medida), limite)

    def ver_endereco(self, trecho: str) -> None:
        self._esperar(lambda: trecho in self.page.url, lambda: f"O endereço é {self.page.url} e não contém {trecho}.")

    def requisicao(self, metodo: str, url: str, status: int, cabecalhos: dict | None = None, corpo: str | None = None, contem: str | None = None, campos: dict | None = None, guardar: dict | None = None) -> None:
        resposta = self.page.request.fetch(url, method=metodo, headers=com_tipo(cabecalhos, corpo), data=corpo)
        conferir_resposta(resposta.status, resposta.text(), status, contem, campos, guardar)

    def simular(self, efeito: str, url: str, metodo: str = "", status: int = 200, corpo: str = "", segundos: float = 0) -> None:
        def responder(route) -> None:
            if route.request.resource_type not in ("xhr", "fetch") or (metodo and route.request.method != metodo):
                route.fallback()
            elif efeito == "sem-conexao":
                route.abort()
            elif efeito == "lenta":
                self.page.wait_for_timeout(segundos * 1000)
                route.fallback()
            else:
                tipo = "application/json" if re.match(r"\s*[\[{\"\d]", corpo) else "text/plain; charset=utf-8"
                route.fulfill(status=status, body=corpo, headers={"access-control-allow-origin": "*", "content-type": tipo})

        self.page.route(lambda endereco: url in endereco, responder)

    def parar_simulacao(self) -> None:
        self.page.unroute_all(behavior="ignoreErrors")

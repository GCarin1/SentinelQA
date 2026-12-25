"""O que os testes fazem na página, com o Selenium. Gerado pelo SentinelQA."""
import os
import time
from pathlib import Path

from selenium import webdriver
from selenium.common.exceptions import JavascriptException, StaleElementReferenceException
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.keys import Keys

from apoio.dados import ESPERA, arquivo, chamar, conferir_tempo, com_tipo, conferir_resposta

_SCRIPT = (Path(__file__).parent / "pagina.js").read_text(encoding="utf-8")
_TECLAS = {"Enter": Keys.ENTER, "Tab": Keys.TAB, "Escape": Keys.ESCAPE, "ArrowDown": Keys.ARROW_DOWN, "ArrowUp": Keys.ARROW_UP}


# Formas de achar um elemento. Um seletor CSS também serve, escrito direto.
def papel(tipo: str, nome: str) -> str:
    return f"papel={tipo}|{nome}"


def rotulo(texto_do_rotulo: str) -> str:
    return f"rotulo={texto_do_rotulo}"


def texto(conteudo: str, tag: str = "") -> str:
    return f"texto={tag}|{conteudo}"


def dentro(onde: str, qual: str) -> str:
    return f"dentro={onde} >> {qual}"


def abrir_navegador() -> webdriver.Chrome:
    opcoes = webdriver.ChromeOptions()
    if os.environ.get("QA_MOSTRAR") != "1":
        opcoes.add_argument("--headless=new")
    if os.environ.get("QA_CHROME"):
        opcoes.binary_location = os.environ["QA_CHROME"]
    for opcao in os.environ.get("QA_OPCOES_DO_CHROME", "").split():
        opcoes.add_argument(opcao)
    navegador = webdriver.Chrome(options=opcoes)
    navegador.set_window_size(1280, 800)
    return navegador


class Pagina:
    def __init__(self, navegador):
        self.navegador = navegador

    def _js(self, nome: str, *valores):
        return self.navegador.execute_script(f"return ({_SCRIPT}).{nome}(...arguments)", *valores)

    def _esperar(self, condicao, mensagem):
        """Tenta até dar certo. A página pode estar trocando no meio de uma tentativa."""
        fim = time.monotonic() + ESPERA
        while True:
            try:
                if condicao():
                    return
            except (JavascriptException, StaleElementReferenceException):
                pass
            assert time.monotonic() < fim, mensagem() if callable(mensagem) else mensagem
            time.sleep(0.2)

    def _achar(self, alvo: str, *estados: str):
        """O elemento, quando ele chega a uma das situações."""
        visto = {"state": "ausente"}

        def pronto() -> bool:
            visto.update(self._js("localizar", [alvo]))
            return visto["state"] in estados

        self._esperar(pronto, lambda: f"O elemento {alvo} está {visto['state']}.")
        return self.navegador.execute_script("return window.__sentinelTarget")

    def tamanho(self, largura: int, altura: int) -> None:
        self.navegador.execute_cdp_cmd("Emulation.setDeviceMetricsOverride", {"width": largura, "height": altura, "deviceScaleFactor": 0, "mobile": False})

    def abrir(self, url: str) -> None:
        self.navegador.get(url)

    def voltar(self) -> None:
        self.navegador.back()

    def recarregar(self) -> None:
        self.navegador.refresh()

    def clicar(self, alvo: str) -> None:
        self._achar(alvo, "pronto").click()

    def duplo_clique(self, alvo: str) -> None:
        ActionChains(self.navegador).double_click(self._achar(alvo, "pronto")).perform()

    def passar_mouse(self, alvo: str) -> None:
        ActionChains(self.navegador).move_to_element(self._achar(alvo, "pronto")).perform()

    def arrastar(self, alvo: str) -> None:
        # O arrasto nativo do navegador só funciona com todos os movimentos juntos, em soltar.
        self._achar(alvo, "pronto")
        self.navegador.execute_script("window.__sentinelArrastado = window.__sentinelTarget")

    def soltar(self, alvo: str) -> None:
        destino = self._achar(alvo, "pronto")
        origem = self.navegador.execute_script("return window.__sentinelArrastado")
        # Os passos curtos fazem a página reconhecer o arrasto.
        ActionChains(self.navegador).click_and_hold(origem).move_by_offset(5, 5).move_to_element(destino).move_by_offset(1, 1).release().perform()

    def preencher(self, alvo: str, valor: str) -> None:
        elemento = self._achar(alvo, "pronto")
        situacao = self._js("preparar", valor)
        assert situacao != "incompativel", f"O elemento {alvo} não aceita este texto."
        if situacao == "digitar":
            elemento.send_keys(valor)

    def selecionar(self, alvo: str, opcao: str) -> None:
        self._achar(alvo, "pronto")
        assert self._js("escolher", opcao) == "pronto", f'A lista {alvo} não tem a opção "{opcao}".'

    def enviar_arquivo(self, alvo: str, nome: str, kb: float = 0, texto: str = "", base64: str = "") -> None:
        self._achar(alvo, "pronto")
        assert self._js("arquivo") == "pronto", f"Não há um campo de arquivo ligado a {alvo}."
        self.navegador.execute_script("return window.__sentinelTarget").send_keys(arquivo(nome, kb, texto, base64))

    def tecla(self, nome: str) -> None:
        ActionChains(self.navegador).send_keys(_TECLAS[nome]).perform()

    def ver_texto(self, conteudo: str) -> None:
        self._esperar(lambda: self._js("temTexto", conteudo), f'O texto "{conteudo}" não apareceu na página.')

    def nao_ver_texto(self, conteudo: str) -> None:
        # A ausência só vale depois que a página terminou de carregar.
        self._esperar(lambda: self._js("parada"), "A página não terminou de carregar.")
        self._esperar(lambda: not self._js("temTexto", conteudo), f'O texto "{conteudo}" apareceu na página.')

    def ver_elemento(self, alvo: str) -> None:
        self._achar(alvo, "pronto", "encoberto", "desabilitado", "repetido")

    def ver_valor(self, alvo: str, valor: str) -> None:
        def mostra() -> bool:
            return self._js("localizar", [alvo])["state"] in ("pronto", "encoberto", "desabilitado") and self._js("temValor", valor)

        self._esperar(mostra, f'O elemento {alvo} não mostra "{valor}".')

    def ver_estado(self, alvo: str, estado: str) -> None:
        def esta() -> bool:
            achado = self._js("localizar", [alvo])["state"]
            if achado not in ("pronto", "encoberto", "desabilitado"):
                return False
            return self._js("recusado") if estado == "recusado" else (achado == "desabilitado") == (estado == "desabilitado")

        self._esperar(esta, f"O elemento {alvo} não está {estado}.")

    def esperar_entrada(self) -> None:
        """O login termina em uma ação: espera a resposta do sistema, sem exigir uma tela conhecida."""

        def estado() -> str:
            return str(self.navegador.get_cookies()) + self._js("guardado")

        antes = estado()
        fim = time.monotonic() + 5
        while time.monotonic() < fim:
            time.sleep(0.2)
            try:
                if estado() != antes:
                    break
            except JavascriptException:
                pass
        self._esperar(lambda: self._js("parada"), "A página não terminou de carregar.")

    def ver_tempo(self, medida: str, limite: float) -> None:
        self._esperar(lambda: self._js("parada"), "A página não terminou de carregar.")
        conferir_tempo(self._js("tempo", medida), limite)

    def ver_endereco(self, trecho: str) -> None:
        self._esperar(lambda: trecho in self.navegador.current_url, lambda: f"O endereço é {self.navegador.current_url} e não contém {trecho}.")

    def requisicao(self, metodo: str, url: str, status: int, cabecalhos: dict | None = None, corpo: str | None = None, contem: str | None = None, campos: dict | None = None, guardar: dict | None = None) -> None:
        cabecalhos = com_tipo(cabecalhos, corpo)
        # A chamada usa a sessão aberta no navegador.
        sessao = self.navegador.execute_cdp_cmd("Network.getCookies", {"urls": [url]})["cookies"]
        if sessao and not any(nome.lower() == "cookie" for nome in cabecalhos):
            cabecalhos["Cookie"] = "; ".join(f"{item['name']}={item['value']}" for item in sessao)
        conferir_resposta(*chamar(metodo, url, cabecalhos, corpo), status, contem, campos, guardar)

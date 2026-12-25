"""Palavras-chave dos testes. Usa o navegador da SeleniumLibrary, então as dela também servem. Gerado pelo SentinelQA."""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from robot.api.deco import keyword, library  # noqa: E402
from robot.libraries.BuiltIn import BuiltIn  # noqa: E402

from apoio import dados  # noqa: E402
from apoio.pagina import Pagina, abrir_navegador  # noqa: E402


@library(scope="GLOBAL", auto_keywords=False)
class SentinelQA:
    """Um texto com <nome> recebe o dado de mesmo nome."""

    @property
    def _pagina(self) -> Pagina:
        return Pagina(BuiltIn().get_library_instance("SeleniumLibrary").driver)

    @keyword
    def abrir_navegador(self):
        BuiltIn().get_library_instance("SeleniumLibrary").register_driver(abrir_navegador(), "sentinelqa")

    @keyword
    def tamanho_da_tela(self, largura: int, altura: int):
        self._pagina.tamanho(largura, altura)

    @keyword
    def abrir(self, caminho: str):
        self._pagina.abrir(self._url(caminho))

    @keyword
    def voltar(self):
        self._pagina.voltar()

    @keyword
    def recarregar(self):
        self._pagina.recarregar()

    @keyword
    def clicar(self, alvo: str):
        self._pagina.clicar(dados.completar(alvo))

    @keyword
    def duplo_clique(self, alvo: str):
        self._pagina.duplo_clique(dados.completar(alvo))

    @keyword
    def passar_mouse(self, alvo: str):
        self._pagina.passar_mouse(dados.completar(alvo))

    @keyword
    def arrastar(self, alvo: str):
        self._pagina.arrastar(dados.completar(alvo))

    @keyword
    def soltar(self, alvo: str):
        self._pagina.soltar(dados.completar(alvo))

    @keyword
    def preencher(self, alvo: str, valor: str):
        self._pagina.preencher(dados.completar(alvo), dados.completar(valor))

    @keyword
    def selecionar(self, alvo: str, opcao: str):
        self._pagina.selecionar(dados.completar(alvo), dados.completar(opcao))

    @keyword
    def enviar_arquivo(self, alvo: str, nome: str, *partes: str):
        """As partes são pares: kb, texto ou base64, cada um seguido do valor."""
        um = dict(zip(partes[::2], partes[1::2]))
        self._pagina.enviar_arquivo(dados.completar(alvo), dados.completar(nome), float(um.get("kb", 0)), dados.completar(um.get("texto", "")), um.get("base64", ""))

    @keyword
    def tecla(self, nome: str):
        self._pagina.tecla(nome)

    @keyword
    def ver_texto(self, conteudo: str):
        self._pagina.ver_texto(dados.completar(conteudo))

    @keyword
    def nao_ver_texto(self, conteudo: str):
        self._pagina.nao_ver_texto(dados.completar(conteudo))

    @keyword
    def ver_elemento(self, alvo: str):
        self._pagina.ver_elemento(dados.completar(alvo))

    @keyword
    def ver_valor(self, alvo: str, valor: str):
        self._pagina.ver_valor(dados.completar(alvo), dados.completar(valor))

    @keyword
    def ver_estado(self, alvo: str, estado: str):
        self._pagina.ver_estado(dados.completar(alvo), estado)

    @keyword
    def esperar_entrada(self):
        self._pagina.esperar_entrada()

    @keyword
    def ver_tempo(self, medida: str, limite: str):
        self._pagina.ver_tempo(medida, float(limite))

    @keyword
    def ver_endereco(self, trecho: str):
        self._pagina.ver_endereco(dados.completar(trecho))

    @keyword
    def requisicao(self, metodo: str, caminho: str, status: int, *partes: str):
        """As partes são pares: corpo, contem, cabecalho:Nome, campo:caminho, guardar:nome ou valor:nome, que entra no corpo no lugar de <nome>. Cada um é seguido do valor."""
        pares = list(zip(partes[::2], partes[1::2]))
        um = {nome: valor for nome, valor in pares if ":" not in nome}
        corpo = um.get("corpo")
        valores = {nome.partition(":")[2]: dados.em_json(dados.completar(valor)) for nome, valor in pares if nome.startswith("valor:")}
        self._pagina.requisicao(
            metodo,
            self._url(caminho),
            status,
            {nome.partition(":")[2]: dados.completar(valor) for nome, valor in pares if nome.startswith("cabecalho:")},
            None if corpo is None else re.sub(r"<([^<>]+)>", lambda achado: valores[achado[1]] if achado[1] in valores else dados.completar(achado[0], json=True), corpo),
            dados.completar(um["contem"]) if "contem" in um else None,
            {nome.partition(":")[2]: dados.completar(valor) for nome, valor in pares if nome.startswith("campo:")},
            {nome.partition(":")[2]: caminho_do_valor for nome, caminho_do_valor in pares if nome.startswith("guardar:")},
        )

    def _url(self, caminho: str) -> str:
        caminho = dados.completar(caminho)
        if caminho.startswith("api:"):
            return dados.api(caminho[4:])
        return caminho if "://" in caminho else dados.endereco(caminho)

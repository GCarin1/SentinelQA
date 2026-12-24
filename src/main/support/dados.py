"""Ambientes, dados e chamadas de API. Gerado pelo SentinelQA."""
import json
import os
import re
import unicodedata
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

RAIZ = Path(__file__).resolve().parent.parent
ESPERA = float(os.environ.get("QA_ESPERA", "10"))


def _carregar_env() -> None:
    arquivo = RAIZ / ".env"
    if not arquivo.exists():
        return
    for linha in arquivo.read_text(encoding="utf-8").splitlines():
        nome, separador, valor = linha.partition("=")
        if separador and not nome.lstrip().startswith("#"):
            os.environ.setdefault(nome.strip(), valor.strip().strip("\"'"))


def _ler(nome: str) -> list:
    return json.loads((RAIZ / "dados" / nome).read_text(encoding="utf-8"))


_carregar_env()
_ambientes = _ler("ambientes.json")
_gerais = _ler("dados.json")
_escolhido = os.environ.get("QA_AMBIENTE")
_ambiente = next((item for item in _ambientes if item["nome"] == _escolhido), None) if _escolhido else next(iter(_ambientes), None)
if _escolhido and _ambiente is None:
    raise ValueError(f"O ambiente {_escolhido} não está em dados/ambientes.json.")


def _variavel(nome: str) -> str:
    sem_acento = "".join(letra for letra in unicodedata.normalize("NFD", nome) if not unicodedata.combining(letra))
    return "QA_" + re.sub(r"^_|_$", "", re.sub(r"[^a-zA-Z0-9]+", "_", sem_acento)).upper()


def _achar(nome: str) -> dict | None:
    listas = [(_ambiente or {}).get("dados", []), _gerais, *(item.get("dados", []) for item in _ambientes)]
    return next((dado for lista in listas for dado in lista if dado["nome"] == nome), None)


def dado(nome: str) -> str:
    """Valor de um dado: a variável do computador vale mais que o arquivo."""
    valor = os.environ.get(_variavel(nome)) or (_achar(nome) or {}).get("valor")
    if valor is None:
        raise ValueError(f"Preencha {_variavel(nome)} no arquivo .env.")
    return valor


def completar(texto: str, json: bool = False) -> str:
    """Troca cada nome de dado escrito como <nome>. Em um corpo JSON, o valor entra como ele é escrito entre aspas."""

    def trocar(achado: re.Match) -> str:
        if _achar(achado[1]) is None:
            return achado[0]
        return em_json(dado(achado[1])) if json else dado(achado[1])

    return re.sub(r"<([^<>]+)>", trocar, texto)


def endereco(caminho: str) -> str:
    return (_ambiente or {}).get("site", "") + caminho


def api(caminho: str) -> str:
    return ((_ambiente or {}).get("api") or (_ambiente or {}).get("site", "")) + caminho


def em_json(texto: str) -> str:
    """O texto como ele entra entre aspas em um corpo JSON."""
    return json.dumps(texto, ensure_ascii=False)[1:-1]


def chamar(metodo: str, url: str, cabecalhos: dict | None, corpo: str | None) -> tuple[int, str]:
    pedido = Request(url, method=metodo, headers=cabecalhos or {}, data=None if corpo is None else corpo.encode())
    try:
        with urlopen(pedido, timeout=ESPERA * 3) as resposta:
            return resposta.status, resposta.read().decode(errors="replace")
    except HTTPError as erro:
        return erro.code, erro.read().decode(errors="replace")


def com_tipo(cabecalhos: dict | None, corpo: str | None) -> dict:
    cabecalhos = dict(cabecalhos or {})
    if corpo and not any(nome.lower() == "content-type" for nome in cabecalhos):
        cabecalhos["Content-Type"] = "application/json"
    return cabecalhos


def como_texto(valor: object) -> str:
    if isinstance(valor, (dict, list)):
        return json.dumps(valor, ensure_ascii=False, separators=(",", ":"))
    if valor is None or isinstance(valor, bool):
        return {None: "null", True: "true", False: "false"}[valor]
    if isinstance(valor, float) and valor.is_integer():
        return str(int(valor))
    return str(valor)


def conferir_resposta(recebido: int, texto: str, status: int, contem: str | None, campos: dict | None) -> None:
    assert recebido == status, f"A requisição retornou {recebido}, e o esperado era {status}."
    assert not contem or contem in texto, f'A resposta não contém "{contem}".'
    if not campos:
        return
    dados = json.loads(texto)
    for caminho, esperado in campos.items():
        atual = dados
        for parte in re.findall(r"[^.\[\]]+", re.sub(r"^\$\.?", "", caminho)):
            if isinstance(atual, list):
                atual = atual[int(parte)] if parte.isdigit() and int(parte) < len(atual) else None
            else:
                atual = atual.get(parte) if isinstance(atual, dict) else None
        assert como_texto(atual) == esperado, f'O campo {caminho} veio "{como_texto(atual)}", e o esperado era "{esperado}".'

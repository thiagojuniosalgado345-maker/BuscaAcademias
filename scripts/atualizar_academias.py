
import csv
import os
import re
import time
import unicodedata
from difflib import SequenceMatcher
from datetime import datetime, timezone

import requests


# ==========================================
# CONFIGURAÇÃO
# ==========================================

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY", "")
DRY_RUN = os.getenv("DRY_RUN", "true").lower() == "true"
CRIAR_NOVOS_RASCUNHOS = os.getenv("CRIAR_NOVOS_RASCUNHOS", "true").lower() == "true"

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
RELATORIO_PATH = "relatorio-openstreetmap.csv"
RELATORIO = []

CIDADES = [
    {"nome": "Montes Claros", "slug": "montes-claros"},
    {"nome": "Janaúba", "slug": "janauba"},
]

session = requests.Session()


def verificar_configuracao():

    if not SUPABASE_URL or not SUPABASE_SECRET_KEY:
        raise RuntimeError(
            "SUPABASE_URL ou SUPABASE_SECRET_KEY não configurado."
        )

    if not SUPABASE_URL.startswith("https://"):
        raise RuntimeError("SUPABASE_URL inválida.")


def supabase_request(method, endpoint, extra_headers=None, **kwargs):

    headers = {
        "apikey": SUPABASE_SECRET_KEY,
        "Content-Type": "application/json",
        "Accept": "application/json",
    }

    if method in ("POST", "PATCH"):
        headers["Prefer"] = "return=minimal"

    if extra_headers:
        headers.update(extra_headers)

    resposta = session.request(
        method,
        f"{SUPABASE_URL}/rest/v1/{endpoint}",
        headers=headers,
        timeout=45,
        **kwargs
    )

    if resposta.status_code == 526:
        raise RuntimeError(
            "Supabase retornou HTTP 526 (falha de certificado TLS na origem). "
            "A execução foi interrompida; não desative a validação TLS."
        )

    if not resposta.ok:
        raise RuntimeError(
            f"Erro no Supabase ({resposta.status_code}): "
            f"{resposta.text[:500]}"
        )

    return resposta


# ==========================================
# NORMALIZAÇÃO
# ==========================================

def normalizar(texto):

    texto = unicodedata.normalize("NFKD", texto or "")

    texto = "".join(
        c for c in texto
        if not unicodedata.combining(c)
    )

    return re.sub(r"[^a-z0-9]", "", texto.lower())


def vazio(valor):

    return valor is None or valor == "" or valor == []


def normalizar_tokens_endereco(texto):
    texto = unicodedata.normalize("NFKD", str(texto or ""))
    texto = "".join(c for c in texto if not unicodedata.combining(c))
    tokens = re.findall(r"[a-z0-9]+", texto.lower())
    tipos = {
        "rua", "r", "avenida", "av", "alameda", "al", "travessa", "tv",
        "rodovia", "rod", "estrada", "est", "praca", "pr", "bairro",
        "numero", "n", "no", "loja", "sala", "andar", "bloco"
    }
    return {token for token in tokens if token not in tipos and not token.isdigit()}


def endereco_coincide(registro, dados):
    """
    Vincula um ponto OSM ao cadastro só quando número e nome da via
    coincidem. Bairro ou centro municipal não são usados como coordenada.
    """
    numero = re.sub(r"\D", "", str(dados.get("_osm_numero") or ""))
    via_osm = dados.get("_osm_rua") or dados.get("endereco") or ""
    via_catalogo = registro.get("endereco") or ""

    if not numero or not via_catalogo or not via_osm:
        return False

    numeros_catalogo = {
        re.sub(r"\D", "", item)
        for item in re.findall(r"\b\d+[A-Za-z]?\b", via_catalogo)
    }
    if numero not in numeros_catalogo:
        return False

    tokens_osm = normalizar_tokens_endereco(via_osm)
    tokens_catalogo = normalizar_tokens_endereco(via_catalogo)
    if not tokens_osm or not tokens_catalogo:
        return False

    sobreposicao = len(tokens_osm & tokens_catalogo) / min(
        len(tokens_osm), len(tokens_catalogo)
    )
    return sobreposicao >= 0.75


def nome_coincide(registro, dados):
    nome_atual = normalizar(str(registro.get("nome") or ""))
    nome_osm = normalizar(str(dados.get("nome") or ""))
    if not nome_atual or not nome_osm:
        return False
    return nome_atual == nome_osm or SequenceMatcher(None, nome_atual, nome_osm).ratio() >= 0.82


def normalizar_url_instagram(valor):
    texto = str(valor or "").strip()
    if not texto:
        return ""
    texto = texto.replace(" ", "")
    if texto.startswith("@"):
        usuario = texto.lstrip("@")
        return f"https://www.instagram.com/{usuario}/" if re.fullmatch(r"[A-Za-z0-9._]{1,30}", usuario) else ""
    if re.fullmatch(r"[A-Za-z0-9._]{1,30}", texto):
        return f"https://www.instagram.com/{texto}/"
    if not texto.startswith(("https://", "http://")):
        texto = "https://" + texto
    if not re.match(r"^https?://(www\\.)?instagram\\.com/", texto, re.I):
        return ""
    return texto


def url_imagem_osm(valor):
    texto = str(valor or "").strip()
    if not re.match(r"^https://", texto, re.I):
        return ""
    return texto


# ==========================================
# BUSCAR ACADEMIAS NO OPENSTREETMAP
# ==========================================


def buscar_openstreetmap(cidade):

    consulta = f"""
    [out:json][timeout:90];

    area
      ["name"="{cidade['nome']}"]
      ["boundary"="administrative"]
      ->.areaCidade;

    (
      nwr["leisure"="fitness_centre"](area.areaCidade);

      nwr["amenity"="gym"](area.areaCidade);

      nwr
        ["leisure"="sports_centre"]
        ["sport"~"fitness|gym",i]
        (area.areaCidade);
    );

    out center tags;
    """

    servidores = [
        "https://overpass-api.de/api/interpreter",
        "https://overpass.private.coffee/api/interpreter"
    ]

    erros = []

    for servidor in servidores:

        for tentativa in range(2):

            try:

                print(f"Consultando: {servidor}")

                resposta = session.post(
                    servidor,
                    data={"data": consulta},
                    headers={
                        "User-Agent": "BuscaAcademias/1.0"
                    },
                    timeout=120
                )

                resposta.raise_for_status()

                dados = resposta.json()

                if dados.get("remark"):
                    raise RuntimeError(dados["remark"])

                return dados.get("elements", [])

            except (
                requests.RequestException,
                ValueError,
                RuntimeError
            ) as erro:

                mensagem = str(erro)

                erros.append(mensagem)

                print(
                    f"Falha na tentativa {tentativa + 1}: "
                    f"{mensagem}"
                )

                time.sleep(20 * (tentativa + 1))

    raise RuntimeError(
        "Todos os servidores Overpass falharam: "
        + " | ".join(erros)
    )



# ==========================================
# ORGANIZAR OS DADOS
# ==========================================

def organizar_academia(elemento, cidade):

    tags = elemento.get("tags", {})

    nome = tags.get("name")

    if not nome:
        return None

    centro = elemento.get("center", {})

    latitude = elemento.get("lat", centro.get("lat"))
    longitude = elemento.get("lon", centro.get("lon"))

    if latitude is None or longitude is None:
        return None

    rua = tags.get("addr:street", "")
    numero = tags.get("addr:housenumber", "")

    endereco = tags.get("addr:full", "")

    if not endereco and rua:
        endereco = f"{rua}, {numero}".strip(", ")

    bairro = (
        tags.get("addr:suburb")
        or tags.get("addr:neighbourhood")
        or tags.get("addr:district")
        or ""
    )

    site = (
        tags.get("contact:website")
        or tags.get("website")
        or ""
    )

    # Só identificamos WhatsApp quando a fonte
    # declara expressamente que é WhatsApp.

    whatsapp = tags.get("contact:whatsapp", "")

    if whatsapp:
        whatsapp = re.sub(r"\D", "", whatsapp)

    telefone = tags.get("contact:phone") or tags.get("phone", "")
    if telefone:
        telefone = re.sub(r"\D", "", telefone)

    if tags.get("leisure") == "fitness_centre" or tags.get("amenity") == "gym":
        categoria = "Academia"
    elif tags.get("leisure") == "sports_centre":
        categoria = "Centro de treinamento"
    else:
        categoria = None

    modalidades = []

    if tags.get("sport"):
        modalidades = [
            item.strip()
            for item in re.split(r"[;,]", tags["sport"])
            if item.strip()
        ]

    instagram = normalizar_url_instagram(
        tags.get("contact:instagram") or tags.get("instagram") or ""
    )
    foto = url_imagem_osm(tags.get("image") or tags.get("photo") or "")

    return {

        "osm_type": elemento["type"],
        "osm_id": elemento["id"],

        "cidade": cidade["slug"],
        "nome": nome,

        "bairro": bairro,
        "endereco": endereco,

        "latitude": float(latitude),
        "longitude": float(longitude),

        "site": site,
        "instagram": instagram,
        "foto": foto,

        "_osm_rua": rua,
        "_osm_numero": numero,

        "whatsapp": whatsapp,
        "telefone": telefone,
        "categoria": categoria,
        "publicado": False,

        "modalidades": modalidades,

        "maps_url": (
            "https://www.google.com/maps/search/?api=1"
            f"&query={latitude},{longitude}"
        ),

        "origem_dados": "OpenStreetMap",

        "osm_atualizado_em": datetime.now(
            timezone.utc
        ).isoformat()

    }


# ==========================================
# LER ACADEMIAS JÁ CADASTRADAS
# ==========================================

def buscar_cadastradas(slug):

    resposta = supabase_request(
        "GET",
        "academias",
        params={
            "select": (
                "id,cidade,nome,bairro,endereco,latitude,"
                "longitude,site,instagram,foto,whatsapp,telefone,categoria,modalidades,maps_url,"
                "osm_type,osm_id,origem_dados"
            ),
            "cidade": f"eq.{slug}",
            "limit": "1000"
        }
    )

    dados = resposta.json()
    if len(dados) >= 1000:
        raise RuntimeError(
            f"A consulta de {slug} atingiu 1.000 registros; "
            "interrompendo para evitar deduplicação com catálogo incompleto."
        )
    return dados


# ==========================================
# ATUALIZAR REGISTRO EXISTENTE
# ==========================================

def atualizar_registro(registro, dados, cadastro_manual=False):
    if DRY_RUN:
        print(
            f"[TESTE] Atualizaria: {registro.get('nome')} "
            f"(ID {registro.get('id')})"
        )
        return

    atualizacao = {
        "osm_type": dados["osm_type"],
        "osm_id": dados["osm_id"],
        "osm_atualizado_em": dados["osm_atualizado_em"],
    }

    if cadastro_manual:

        # Preserva os dados manuais.
        # Só completa os campos que estão vazios.

        campos = [
            "bairro",
            "endereco",
            "latitude",
            "longitude",
            "site",
            "instagram",
            "foto",
            "whatsapp",
            "telefone",
            "categoria",
            "modalidades",
            "maps_url",
        ]

        for campo in campos:

            valor = dados.get(campo)

            if vazio(registro.get(campo)) and not vazio(valor):
                atualizacao[campo] = valor

        nota_osm = (
            "OpenStreetMap vinculado por coincidência de nome e endereço "
            "com número da via; coordenadas preenchidas a partir do objeto cartográfico."
        )
        origem_anterior = str(registro.get("origem_dados") or "").strip()
        atualizacao["origem_dados"] = (
            f"{origem_anterior} | {nota_osm}".strip(" |")
            if origem_anterior else nota_osm
        )

    else:

        # Registros criados pelo importador podem
        # receber atualizações da fonte original.

        campos = [
            "nome",
            "bairro",
            "endereco",
            "latitude",
            "longitude",
            "site",
            "instagram",
            "foto",
            "whatsapp",
            "telefone",
            "categoria",
            "modalidades",
            "maps_url",
        ]

        for campo in campos:

            valor = dados.get(campo)

            if not vazio(valor):
                atualizacao[campo] = valor

        atualizacao["origem_dados"] = "OpenStreetMap"

    supabase_request(
        "PATCH",
        "academias",
        params={"id": f"eq.{registro['id']}"},
        json=atualizacao
    )


# ==========================================
# INSERIR ACADEMIA NOVA
# ==========================================


def inserir_academia(dados):

    if DRY_RUN:

        print("[TESTE] NOVA ACADEMIA ENCONTRADA")

        for campo in [
            "nome",
            "cidade",
            "bairro",
            "endereco",
            "latitude",
            "longitude",
            "site",
            "osm_type",
            "osm_id"
        ]:

            print(f"{campo}: {dados.get(campo)}")

        return

    # Não usar UPSERT aqui: em uma colisão concorrente, merge-duplicates
    # poderia sobrescrever campos administrativos, inclusive publicado=true.
    # Uma colisão é interrompida para revisão, sem alterar o registro existente.
    dados_para_gravar = {
        chave: valor for chave, valor in dados.items()
        if not chave.startswith("_")
    }
    resposta = supabase_request(
        "POST",
        "academias",
        extra_headers={"Prefer": "return=representation"},
        json=dados_para_gravar
    )

    retornados = resposta.json()
    if len(retornados) != 1:
        raise RuntimeError(
            "O Supabase não confirmou exatamente uma nova academia inserida."
        )

    if retornados[0].get("publicado") is not False:
        raise RuntimeError(
            "A nova academia não retornou como rascunho; interrompendo a importação."
        )



# ==========================================
# PROCESSAR CADA CIDADE
# ==========================================


def importar_cidade(cidade):

    print("\n====================================")
    print("Cidade:", cidade["nome"])
    print("====================================")

    elementos = buscar_openstreetmap(cidade)

    print("Registros encontrados na fonte:", len(elementos))

    unicos = {}

    for elemento in elementos:
        chave = (elemento["type"], elemento["id"])
        unicos[chave] = elemento

    cadastradas = buscar_cadastradas(cidade["slug"])

    por_osm = {
        (r["osm_type"], int(r["osm_id"])): r
        for r in cadastradas
        if r.get("osm_type") and r.get("osm_id") is not None
    }

    inseridas = 0
    atualizadas = 0
    vinculadas = 0
    ignoradas = 0

    for elemento in unicos.values():

        dados = organizar_academia(elemento, cidade)

        if not dados:

            tags = elemento.get("tags", {})

            print(
                "[IGNORADA: sem nome ou localização]",
                elemento["type"],
                elemento["id"],
                tags
            )

            RELATORIO.append({
                "cidade": cidade["nome"],
                "nome": tags.get("name", ""),
                "osm_type": elemento["type"],
                "osm_id": elemento["id"],
                "resultado": "ignorada",
                "motivo": "Sem nome ou localização válida",
            })
            ignoradas += 1
            continue

        chave = (dados["osm_type"], dados["osm_id"])

        # 1. Procurar pelo identificador do OpenStreetMap.

        existente = por_osm.get(chave)

        if existente:

            manual = (
                existente.get("origem_dados")
                != "OpenStreetMap"
            )

            atualizar_registro(
                existente,
                dados,
                cadastro_manual=manual
            )

            RELATORIO.append({
                "cidade": cidade["nome"],
                "nome": dados["nome"],
                "osm_type": dados["osm_type"],
                "osm_id": dados["osm_id"],
                "resultado": "simulada_atualizacao" if DRY_RUN else "atualizada",
                "motivo": (
                    "Cadastro manual: somente campos vazios foram completados"
                    if manual else "Dados OSM atualizados"
                ),
            })
            atualizadas += 1
            continue

        # 2. Procurar unidade cadastrada usando nome + rua + número.
        # Nome isolado não basta: redes podem ter filiais com a mesma marca.

        mesmos_nomes = [
            r for r in cadastradas
            if normalizar(str(r.get("nome") or "")) == normalizar(dados["nome"])
        ]
        correspondencias = [
            r for r in cadastradas
            if nome_coincide(r, dados) and endereco_coincide(r, dados)
        ]

        if len(correspondencias) == 1:
            existente = correspondencias[0]
            if not existente.get("osm_id"):
                atualizar_registro(
                    existente,
                    dados,
                    cadastro_manual=True
                )
                existente["osm_type"] = dados["osm_type"]
                existente["osm_id"] = dados["osm_id"]
                por_osm[chave] = existente
                RELATORIO.append({
                    "cidade": cidade["nome"],
                    "nome": dados["nome"],
                    "osm_type": dados["osm_type"],
                    "osm_id": dados["osm_id"],
                    "resultado": "simulada_vinculacao" if DRY_RUN else "vinculada",
                    "motivo": "Nome, rua e número coincidem; campos vazios completados.",
                })
                vinculadas += 1
                continue

        # Sinais de correspondência parcial ou endereço conflitante exigem
        # revisão humana. Não associar pino a filial diferente.
        sinais_nome = mesmos_nomes or [
            r for r in cadastradas if nome_coincide(r, dados)
        ]
        sinais_endereco = [
            r for r in cadastradas if endereco_coincide(r, dados)
        ]
        if sinais_nome or sinais_endereco:
            motivo = (
                "Nome ou endereço sugerem a mesma unidade, mas não houve "
                "correspondência inequívoca entre nome, rua e número."
            )
            RELATORIO.append({
                "cidade": cidade["nome"],
                "nome": dados["nome"],
                "osm_type": dados["osm_type"],
                "osm_id": dados["osm_id"],
                "resultado": "revisao_manual",
                "motivo": motivo,
            })
            ignoradas += 1
            continue

        # 3. Em execução de enriquecimento, não cria fichas novas.
        if not CRIAR_NOVOS_RASCUNHOS:
            RELATORIO.append({
                "cidade": cidade["nome"],
                "nome": dados["nome"],
                "osm_type": dados["osm_type"],
                "osm_id": dados["osm_id"],
                "resultado": "sem_correspondencia_inequivoca",
                "motivo": "Sem cadastro com nome + endereço compatíveis; não houve alteração.",
            })
            ignoradas += 1
            continue

        # 4. Cadastrar academia nova como rascunho.

        inserir_academia(dados)
        RELATORIO.append({
            "cidade": cidade["nome"],
            "nome": dados["nome"],
            "osm_type": dados["osm_type"],
            "osm_id": dados["osm_id"],
            "resultado": "simulada_novo_rascunho" if DRY_RUN else "novo_rascunho",
            "motivo": "Criado com publicado=false; depende de revisão administrativa",
        })

        inseridas += 1

        cadastradas.append(dados)
        por_osm[chave] = dados

    print("\nResultado de", cidade["nome"])
    print("Novas:", inseridas)
    print("Atualizadas:", atualizadas)
    print("Cadastros manuais vinculados:", vinculadas)
    print("Ignoradas para revisão:", ignoradas)



# ==========================================
# EXECUÇÃO
# ==========================================

def main():

    verificar_configuracao()

    print(
        "Modo de execução:",
        "SIMULAÇÃO" if DRY_RUN else "GRAVAÇÃO DE RASCUNHOS"
    )

    try:
        for indice, cidade in enumerate(CIDADES):

            importar_cidade(cidade)

            if indice < len(CIDADES) - 1:
                time.sleep(8)

        print("\nIMPORTAÇÃO FINALIZADA!")
    finally:
        campos = ["cidade", "nome", "osm_type", "osm_id", "resultado", "motivo"]
        with open(RELATORIO_PATH, "w", newline="", encoding="utf-8-sig") as arquivo:
            escritor = csv.DictWriter(arquivo, fieldnames=campos)
            escritor.writeheader()
            escritor.writerows(RELATORIO)

        print("Relatório salvo em:", RELATORIO_PATH)


if __name__ == "__main__":
    main()

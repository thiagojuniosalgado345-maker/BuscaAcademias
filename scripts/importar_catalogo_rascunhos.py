import csv
import os
import re
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path
from urllib.parse import quote_plus

import requests


# =====================================================
# CONFIGURAÇÃO
# =====================================================

BASE = Path(__file__).resolve().parents[1]
OUTPUT = BASE / "relatorio-importacao-catalogo.csv"

SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY", "").strip()
DRY_RUN = os.getenv("DRY_RUN", "true").strip().lower() != "false"

TABELA_CANDIDATAS = "academias_candidatas_cnpj"
TABELA_PUBLICA = "academias"

TAMANHO_LOTE = 50
TIMEOUT = 60
LIMITE_CANDIDATAS = 1000
LIMITE_CATALOGO = 5000

CATEGORIAS_PERMITIDAS = {
    "Academia",
    "Centro de treinamento",
    "Escola de atividade física",
    "Estúdio especializado",
    "Pilates",
    "Clube / complexo esportivo",
    "Centro de atividade física e bem-estar",
}

session = requests.Session()
RELATORIO = []


# =====================================================
# CONEXÃO
# =====================================================

def validar_configuracao():
    if not SUPABASE_URL.startswith("https://") or not SUPABASE_SECRET_KEY:
        raise RuntimeError(
            "SUPABASE_URL e SUPABASE_SECRET_KEY devem estar configurados."
        )


def headers_supabase(prefer=None):
    headers = {
        "apikey": SUPABASE_SECRET_KEY,
        "Authorization": f"Bearer {SUPABASE_SECRET_KEY}",
        "Content-Type": "application/json",
        "Accept": "application/json",
    }
    if prefer:
        headers["Prefer"] = prefer
    return headers


def endpoint(tabela):
    return f"{SUPABASE_URL}/rest/v1/{tabela}"


def verificar_resposta(resposta, contexto):
    if resposta.status_code == 526:
        raise RuntimeError(
            "Supabase retornou HTTP 526 (falha de certificado TLS na origem). "
            f"Operação interrompida em: {contexto}. Não desative a validação TLS."
        )
    if not resposta.ok:
        raise RuntimeError(
            f"Erro no Supabase em {contexto} ({resposta.status_code}): "
            f"{resposta.text[:1200]}"
        )


# =====================================================
# NORMALIZAÇÃO E DEDUPLICAÇÃO ENTRE FONTES
# =====================================================

def somente_digitos(valor):
    return re.sub(r"\D", "", str(valor or ""))


def normalizar(valor):
    texto = unicodedata.normalize("NFKD", str(valor or ""))
    texto = "".join(c for c in texto if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]", "", texto.lower())


def normalizar_telefone(valor):
    digitos = somente_digitos(valor)
    if digitos.startswith("55") and len(digitos) in (12, 13):
        digitos = digitos[2:]
    if digitos.startswith("0") and len(digitos) in (11, 12):
        digitos = digitos[1:]
    return digitos


def telefones_coincidem(a, b):
    a = normalizar_telefone(a)
    b = normalizar_telefone(b)
    return len(a) >= 10 and a == b


def similaridade(a, b):
    a = normalizar(a)
    b = normalizar(b)
    if not a or not b:
        return 0.0
    return SequenceMatcher(None, a, b).ratio()


def encontrar_possivel_duplicado(candidato, existentes):
    """
    Retorna um registro para revisão quando há sinais fortes de duplicidade.
    Não bloqueia filiais com o mesmo nome quando os endereços são diferentes
    e não há telefone coincidente.
    """
    nome = candidato.get("nome")
    endereco = candidato.get("endereco")
    telefone = candidato.get("telefone")
    cidade = candidato.get("cidade")

    for atual in existentes:
        if atual.get("cidade") != cidade:
            continue

        if telefones_coincidem(
            telefone,
            atual.get("telefone") or atual.get("whatsapp"),
        ):
            return atual

        score_nome = similaridade(nome, atual.get("nome"))
        score_endereco = similaridade(endereco, atual.get("endereco"))

        mesmo_endereco = bool(endereco and atual.get("endereco")) and score_endereco >= 0.90
        endereco_incompleto = not endereco or not atual.get("endereco")

        if mesmo_endereco and score_nome >= 0.78:
            return atual

        if score_nome >= 0.97 and endereco_incompleto:
            return atual

    return None


# =====================================================
# BUSCAR CANDIDATAS E CATÁLOGO
# =====================================================

def buscar_candidatos():
    resposta = session.get(
        endpoint(TABELA_CANDIDATAS),
        headers=headers_supabase(),
        params={
            "select": (
                "id,cnpj,cidade,nome_fantasia,razao_social,"
                "bairro,endereco,telefone,categoria_sugerida,status_revisao"
            ),
            "status_revisao": "eq.pendente",
            "order": "id.asc",
            "limit": str(LIMITE_CANDIDATAS),
        },
        timeout=TIMEOUT,
    )
    verificar_resposta(resposta, "consulta de candidatas CNPJ")

    dados = resposta.json()
    if len(dados) >= LIMITE_CANDIDATAS:
        raise RuntimeError(
            f"A consulta atingiu {LIMITE_CANDIDATAS} candidatas. "
            "A importação foi interrompida para evitar processar uma lista incompleta."
        )
    return dados


def buscar_catalogo_existente():
    resposta = session.get(
        endpoint(TABELA_PUBLICA),
        headers=headers_supabase(),
        params={
            "select": "id,cnpj,cidade,nome,endereco,telefone,whatsapp,publicado",
            "order": "id.asc",
            "limit": str(LIMITE_CATALOGO),
        },
        timeout=TIMEOUT,
    )
    verificar_resposta(resposta, "consulta do catálogo existente")

    dados = resposta.json()
    if len(dados) >= LIMITE_CATALOGO:
        raise RuntimeError(
            f"O catálogo atingiu {LIMITE_CATALOGO} registros. "
            "A importação foi interrompida para evitar deduplicação incompleta."
        )
    return dados


# =====================================================
# TRANSFORMAÇÃO E VALIDAÇÃO
# =====================================================

def normalizar_cidade(cidade):
    cidade = str(cidade or "").strip().lower()
    if cidade == "montes-claros":
        return "Montes Claros"
    if cidade == "janauba":
        return "Janaúba"
    raise ValueError(f"Cidade não reconhecida: {cidade}")


def transformar_candidata(candidata):
    cnpj = somente_digitos(candidata.get("cnpj"))
    nome = (
        str(candidata.get("nome_fantasia") or "").strip()
        or str(candidata.get("razao_social") or "").strip()
    )
    cidade_slug = str(candidata.get("cidade") or "").strip().lower()
    cidade_nome = normalizar_cidade(cidade_slug)
    endereco = str(candidata.get("endereco") or "").strip()
    bairro = str(candidata.get("bairro") or "").strip() or None
    telefone = somente_digitos(candidata.get("telefone")) or None
    categoria = str(candidata.get("categoria_sugerida") or "").strip()

    if len(cnpj) != 14:
        raise ValueError("CNPJ ausente ou inválido.")
    if not nome:
        raise ValueError("Nome ausente.")
    if not endereco:
        raise ValueError("Endereço ausente.")
    if categoria not in CATEGORIAS_PERMITIDAS:
        raise ValueError("Categoria fora da lista de importação automática.")

    consulta_maps = quote_plus(
        f"{nome}, {endereco}, {cidade_nome}, MG, Brasil"
    )

    return {
        "cnpj": cnpj,
        "nome": nome,
        "cidade": cidade_slug,
        "bairro": bairro,
        "endereco": endereco,
        "telefone": telefone,
        "categoria": categoria,
        "modalidades": [],
        "maps_url": (
            "https://www.google.com/maps/search/?api=1&query="
            + consulta_maps
        ),
        "origem_dados": (
            "Receita Federal / Cloud CNPJ via BigQuery. "
            "Rascunho automático; dados dependem de conferência administrativa."
        ),
        "publicado": False,
    }


# =====================================================
# GRAVAÇÃO CONTROLADA
# =====================================================

def inserir_lotes(registros):
    inseridos = []

    for inicio in range(0, len(registros), TAMANHO_LOTE):
        lote = registros[inicio:inicio + TAMANHO_LOTE]
        resposta = session.post(
            endpoint(TABELA_PUBLICA),
            headers=headers_supabase("return=representation"),
            json=lote,
            timeout=TIMEOUT,
        )
        verificar_resposta(resposta, "inserção de rascunhos no catálogo")

        retornados = resposta.json()
        if len(retornados) != len(lote):
            raise RuntimeError(
                "O Supabase retornou quantidade diferente da enviada. "
                "Interrompendo para conferência."
            )

        esperados = {item["cnpj"] for item in lote}
        recebidos = {somente_digitos(item.get("cnpj")) for item in retornados}
        if esperados != recebidos:
            raise RuntimeError(
                "Os CNPJs retornados pelo Supabase não correspondem ao lote enviado."
            )

        if any(item.get("publicado") is not False for item in retornados):
            raise RuntimeError(
                "Validação pós-inserção falhou: um registro não retornou como rascunho."
            )

        inseridos.extend(retornados)
        print(f"Rascunhos inseridos: {len(inseridos)}")

    return inseridos


def marcar_candidatas_importadas(ids):
    ids = sorted({int(valor) for valor in ids if valor is not None})
    atualizados = 0

    for inicio in range(0, len(ids), 80):
        grupo = ids[inicio:inicio + 80]
        filtro = "in.(" + ",".join(str(valor) for valor in grupo) + ")"

        resposta = session.patch(
            endpoint(TABELA_CANDIDATAS),
            headers=headers_supabase("return=representation"),
            params={
                "id": filtro,
                "status_revisao": "eq.pendente",
                "select": "id,status_revisao",
            },
            json={"status_revisao": "importado"},
            timeout=TIMEOUT,
        )
        verificar_resposta(resposta, "atualização do status das candidatas")

        retornados = resposta.json()
        ids_retornados = {int(item["id"]) for item in retornados}
        if ids_retornados != set(grupo):
            raise RuntimeError(
                "Nem todas as candidatas elegíveis tiveram o status confirmado "
                "como importado. A execução pode ser repetida com segurança."
            )
        atualizados += len(retornados)

    return atualizados


# =====================================================
# RELATÓRIO
# =====================================================

def salvar_relatorio():
    campos = [
        "candidata_id",
        "cnpj",
        "cidade",
        "nome",
        "categoria",
        "resultado",
        "academia_id",
        "motivo",
    ]
    with OUTPUT.open("w", newline="", encoding="utf-8-sig") as arquivo:
        escritor = csv.DictWriter(arquivo, fieldnames=campos)
        escritor.writeheader()
        escritor.writerows(RELATORIO)


# =====================================================
# EXECUÇÃO PRINCIPAL
# =====================================================

def main():
    validar_configuracao()

    print("============================================")
    print("IMPORTAÇÃO SEGURA DE CANDIDATAS PARA O CATÁLOGO")
    print("============================================")
    print("Modo:", "SIMULAÇÃO" if DRY_RUN else "IMPORTAÇÃO REAL")

    candidatos = buscar_candidatos()
    existentes = buscar_catalogo_existente()

    por_cnpj = {
        somente_digitos(item.get("cnpj")): item
        for item in existentes
        if item.get("cnpj")
    }

    preparados = []
    ids_ja_no_catalogo = []

    for candidata in candidatos:
        nome = (
            str(candidata.get("nome_fantasia") or "").strip()
            or str(candidata.get("razao_social") or "").strip()
        )
        categoria = candidata.get("categoria_sugerida")
        cnpj = somente_digitos(candidata.get("cnpj"))

        try:
            registro = transformar_candidata(candidata)
        except (ValueError, TypeError) as erro:
            resultado = (
                "aguardando_classificacao"
                if "Categoria fora" in str(erro)
                else "dados_incompletos"
            )
            RELATORIO.append({
                "candidata_id": candidata.get("id"),
                "cnpj": cnpj,
                "cidade": candidata.get("cidade"),
                "nome": nome,
                "categoria": categoria,
                "resultado": resultado,
                "academia_id": "",
                "motivo": str(erro),
            })
            continue

        if cnpj in por_cnpj:
            atual = por_cnpj[cnpj]
            ids_ja_no_catalogo.append(candidata["id"])
            RELATORIO.append({
                "candidata_id": candidata["id"],
                "cnpj": cnpj,
                "cidade": registro["cidade"],
                "nome": registro["nome"],
                "categoria": registro["categoria"],
                "resultado": "ja_existe_no_catalogo",
                "academia_id": atual.get("id", ""),
                "motivo": "CNPJ já vinculado a uma academia; sem novo cadastro.",
            })
            continue

        duplicado = encontrar_possivel_duplicado(registro, existentes)
        if duplicado:
            RELATORIO.append({
                "candidata_id": candidata["id"],
                "cnpj": cnpj,
                "cidade": registro["cidade"],
                "nome": registro["nome"],
                "categoria": registro["categoria"],
                "resultado": "revisar_possivel_duplicidade",
                "academia_id": duplicado.get("id", ""),
                "motivo": (
                    "Nome/endereço/telefone indicam possível registro já existente. "
                    "Candidata mantida pendente para conferência humana."
                ),
            })
            continue

        preparados.append((candidata, registro))
        # Também compara os próximos candidatos entre si, não apenas com o banco.
        existentes.append({
            **registro,
            "id": "",
        })
        por_cnpj[cnpj] = {"id": "", **registro}

    print("\n--------------- RESUMO ----------------")
    print("Candidatas pendentes consultadas:", len(candidatos))
    print("Novos rascunhos preparados:", len(preparados))
    print("CNPJs já presentes no catálogo:", len(ids_ja_no_catalogo))
    print(
        "Casos para revisão por possível duplicidade:",
        sum(1 for item in RELATORIO if item["resultado"] == "revisar_possivel_duplicidade"),
    )
    print(
        "Candidatas fora da classificação automática:",
        sum(1 for item in RELATORIO if item["resultado"] == "aguardando_classificacao"),
    )
    print(
        "Candidatas com dados incompletos:",
        sum(1 for item in RELATORIO if item["resultado"] == "dados_incompletos"),
    )

    if DRY_RUN:
        for candidata, registro in preparados:
            RELATORIO.append({
                "candidata_id": candidata["id"],
                "cnpj": registro["cnpj"],
                "cidade": registro["cidade"],
                "nome": registro["nome"],
                "categoria": registro["categoria"],
                "resultado": "simulado_como_rascunho",
                "academia_id": "",
                "motivo": "Sem duplicidade detectada; nenhuma gravação realizada.",
            })
        salvar_relatorio()
        print("\nSIMULAÇÃO CONCLUÍDA. Nenhum dado foi alterado.")
        print("Relatório:", OUTPUT)
        return

    registros = [registro for _, registro in preparados]
    inseridos = inserir_lotes(registros) if registros else []

    ids_importados = list(ids_ja_no_catalogo)
    ids_por_cnpj = {
        registro["cnpj"]: candidata["id"]
        for candidata, registro in preparados
    }

    for linha in inseridos:
        cnpj = somente_digitos(linha.get("cnpj"))
        candidata_id = ids_por_cnpj.get(cnpj)
        if candidata_id is None:
            raise RuntimeError(
                f"Não foi possível reconciliar o CNPJ {cnpj} com a candidata de origem."
            )
        ids_importados.append(candidata_id)
        RELATORIO.append({
            "candidata_id": candidata_id,
            "cnpj": cnpj,
            "cidade": linha.get("cidade"),
            "nome": linha.get("nome"),
            "categoria": linha.get("categoria"),
            "resultado": "rascunho_inserido",
            "academia_id": linha.get("id", ""),
            "motivo": "Inserido no catálogo com publicado=false; aguarda aprovação administrativa.",
        })

    marcadas = marcar_candidatas_importadas(ids_importados) if ids_importados else 0

    salvar_relatorio()
    print("\nIMPORTAÇÃO FINALIZADA.")
    print("Novos rascunhos inseridos:", len(inseridos))
    print("Candidatas existentes conciliadas:", len(ids_ja_no_catalogo))
    print("Candidatas marcadas como importado:", marcadas)
    print("Candidatas mantidas pendentes para revisão:", len(candidatos) - marcadas)
    print("Nenhuma academia foi publicada automaticamente.")
    print("Relatório:", OUTPUT)


if __name__ == "__main__":
    main()

import unittest

from scripts.importar_catalogo_rascunhos import (
    encontrar_possivel_duplicado,
    normalizar,
    normalizar_telefone,
    telefones_coincidem,
)


class TestNormalizacao(unittest.TestCase):
    def test_remove_acentos_e_pontuacao(self):
        self.assertEqual(normalizar("São João Fitness!"), "saojoaofitness")

    def test_normaliza_telefone_com_codigo_do_pais(self):
        self.assertEqual(
            normalizar_telefone("+55 (38) 99999-1234"),
            "38999991234",
        )

    def test_compara_telefone_nacional_e_com_codigo_do_pais(self):
        self.assertTrue(
            telefones_coincidem("38 99999-1234", "+55 38 99999-1234")
        )


class TestDeduplicacao(unittest.TestCase):
    def setUp(self):
        self.candidato = {
            "cidade": "montes-claros",
            "nome": "Academia Alpha Fitness",
            "endereco": "Rua das Flores, 100",
            "telefone": "38999991234",
        }

    def test_detecta_nome_e_endereco_iguais(self):
        existentes = [{
            "id": 10,
            "cidade": "montes-claros",
            "nome": "Academia Alpha Fitness",
            "endereco": "Rua das Flores, 100",
            "telefone": None,
            "whatsapp": None,
        }]
        self.assertEqual(
            encontrar_possivel_duplicado(self.candidato, existentes)["id"],
            10,
        )

    def test_nao_confunde_filiais_com_enderecos_diferentes(self):
        existentes = [{
            "id": 11,
            "cidade": "montes-claros",
            "nome": "Academia Alpha Fitness",
            "endereco": "Avenida Brasil, 900",
            "telefone": "38988881234",
            "whatsapp": None,
        }]
        self.assertIsNone(
            encontrar_possivel_duplicado(self.candidato, existentes)
        )

    def test_telefone_igual_exige_revisao_mesmo_com_endereco_alterado(self):
        existentes = [{
            "id": 12,
            "cidade": "montes-claros",
            "nome": "Alpha Fitness",
            "endereco": "Rua antiga, 20",
            "telefone": "+55 38 99999-1234",
            "whatsapp": None,
        }]
        self.assertEqual(
            encontrar_possivel_duplicado(self.candidato, existentes)["id"],
            12,
        )

    def test_nao_compara_estabelecimentos_de_cidades_diferentes(self):
        existentes = [{
            "id": 13,
            "cidade": "janauba",
            "nome": "Academia Alpha Fitness",
            "endereco": "Rua das Flores, 100",
            "telefone": "38999991234",
            "whatsapp": None,
        }]
        self.assertIsNone(
            encontrar_possivel_duplicado(self.candidato, existentes)
        )


if __name__ == "__main__":
    unittest.main()

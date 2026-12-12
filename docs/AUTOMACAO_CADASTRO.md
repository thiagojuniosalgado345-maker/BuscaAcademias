# Automação de cadastro de academias

## Fluxo

O workflow .github/workflows/automacao-cadastro-semanal.yml executa às segundas-feiras, às 08:00 no horário de Montes Claros (11:00 UTC).

1. **OpenStreetMap:** busca academias em Montes Claros e Janaúba. Cria novos registros com publicado=false, atualiza registros cuja origem é OSM e completa somente campos vazios de cadastros manuais vinculados. Não exclui registros que deixem de aparecer na fonte.
2. **BigQuery / CNPJ:** consulta estabelecimentos ativos em Minas Gerais nas duas cidades. A consulta tem limite de 30 GB processados. O CNAE principal 9313-1/00 recebe a categoria automática "Academia"; quando 9313-1/00 aparece apenas como CNAE secundário, o registro fica fora da importação automática.
3. **Conciliação com o catálogo:** candidatas elegíveis são comparadas com o catálogo por CNPJ, nome, endereço e telefone. CNPJ já presente é conciliado; possível duplicidade fica pendente para conferência; novos registros são inseridos como rascunhos.
4. **Revisão humana:** o painel administrativo abre por padrão em "Rascunhos para revisar". O administrador confere e corrige os dados e só então muda a visibilidade para publicado.

## Regras de segurança

- A automação nunca define publicado=true.
- Nenhum cadastro é apagado porque sumiu de uma fonte externa.
- Dados de contato do CNPJ são armazenados como telefone; telefone não é tratado como WhatsApp.
- Quando a comparação encontra sinais de possível duplicidade, a candidata não é inserida automaticamente.
- Candidatas conciliadas com um registro existente passam para status_revisao=importado; itens ambíguos ou fora da classificação automática permanecem pendentes.
- Os workflows usam SUPABASE_SECRET_KEY, SUPABASE_URL, GCP_PROJECT_ID e GOOGLE_CREDENTIALS_JSON nos GitHub Actions Secrets. Não grave esses valores no repositório.
- HTTP 526 é tratado como falha de TLS. A automação interrompe a operação afetada; não desative a validação TLS como contorno.

## Execução manual e teste

Em GitHub → Actions → **Automação semanal de cadastro de academias** → Run workflow:

- dry_run=true (padrão): consulta e gera relatórios sem inserir ou atualizar dados.
- dry_run=false: executa a coleta e grava novos registros somente como rascunhos.

A execução semanal usa gravação real de rascunhos, mas nunca publica academias. O workflow só começa a ser agendado depois que a alteração estiver na branch padrão main. Enquanto estiver apenas na branch de revisão, pode ser validado pelo CI, mas não será executado pelo cron.

## Relatórios

Cada execução tenta anexar os relatórios relatorio-openstreetmap.csv e relatorio-importacao-catalogo.csv como artifact do GitHub Actions, com retenção de 30 dias. O resumo da execução também mostra o resultado de cada etapa.

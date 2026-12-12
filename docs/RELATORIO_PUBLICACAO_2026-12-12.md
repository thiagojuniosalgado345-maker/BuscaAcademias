# Relatório de publicação e auditoria do catálogo

**Data:** 12 de dezembro de 2026  
**Projeto Supabase:** `bsihmwcnixszgiaovbnf`  
**Commit da estabilização:** `1c76505c4ab4bdf2e3f337f06cb1a19c9887d467`

## Resultado

Após a auditoria e a publicação controlada, o catálogo ficou com **229 estabelecimentos publicados**:

| Cidade | Publicadas | Rascunhos retidos |
|---|---:|---:|
| Montes Claros | 197 | 2 |
| Janaúba | 32 | 0 |
| **Total** | **229** | **2** |

Os dois rascunhos retidos são registros legados sem endereço e sem contato:
- **ID 1 — Academia Power:** sem endereço, telefone ou link de localização; há um cadastro específico de Power Fit no catálogo. Mantido para confirmar se é uma unidade independente ou duplicidade.
- **ID 3 — WF11:** nome de marca sem unidade identificável, sem endereço, telefone ou link de localização. As unidades individualizadas da marca já estão cadastradas. Mantido fora do catálogo até identificação da unidade.

Os registros foram preservados no banco. Nenhum dado foi apagado.

## Critério de publicação

Os 225 rascunhos auditados antes da publicação tinham:
- Nome, cidade, categoria e endereço preenchidos.
- Link HTTPS de localização no Google Maps.
- 212 CNPJs com situação cadastral ativa (código 02) na tabela de candidatas.
- 13 cadastros sem CNPJ, mas com fonte pública registrada e endereço localizável.

Os 225 foram inicialmente publicados. Na auditoria editorial posterior, os dois registros legados descritos acima foram retirados da exibição pública, resultando em 229 publicações no total (incluindo os registros que já estavam publicados antes do lote).

## Qualidade dos dados públicos

Auditoria final no banco:
- 229 publicados.
- 0 publicados sem endereço.
- 0 publicados sem link HTTPS do Maps.
- 0 fotos de banco de imagens Unsplash usadas como se fossem fotos da unidade.
- 227 sem coordenadas geográficas exatas; esses locais não recebem pinos fictícios.
- 137 sem horário estruturado; o site deve exibir “Horário não informado”.
- 228 sem foto própria; o site usa a imagem neutra “Foto em breve”.
- 2 sem telefone e WhatsApp, mas com endereço e link de localização.
- 0 coordenadas fora dos intervalos válidos.
- 0 avaliações fora da escala de 0 a 5.

As imagens genéricas foram removidas de fichas antigas. Notas antigas sem fonte rastreável também foram limpas. As notas com fonte identificável foram mantidas, sujeitas à atualização das respectivas fontes.

## Candidatas CNPJ

Após conciliação:
- 212 `importado`.
- 67 `pendente`, pois a categoria principal não se enquadra na importação automática ou exige revisão.
- 2 `duplicado`.

Nenhuma das 67 candidatas pendentes foi publicada por inferência. Não se deve converter atividade secundária em comprovação automática de academia.

## Segurança e leitura pública

- RLS mantém a leitura pública restrita a `publicado = true`.
- A simulação de consulta com o papel `anon` retornou 229 registros publicados.
- Os dois rascunhos retidos não são retornados ao visitante anônimo.
- A edição do painel administrativo exige função admin em `app_metadata`.
- Os registros novos continuam entrando como rascunho.

## Código e validação

O PR #1 foi mesclado em `main` pelo commit `1c76505c4ab4bdf2e3f337f06cb1a19c9887d467`.

A execução de validação após o merge concluiu com sucesso:
- GitHub Actions run `48994110523`: validação de código.
- JavaScript: `node --check`.
- Python: `compileall`.
- Testes unitários de deduplicação.

O workflow legado `Importar candidatos no catalogo como rascunhos` também rodou em modo `DRY_RUN=true` após o merge (run `48994110505`): não inseriu nem alterou dados; reconheceu 212 CNPJs já presentes e manteve 67 candidatas fora da classificação automática.

## Melhorias ainda necessárias para elevar a qualidade

A publicação não equivale a enriquecimento completo. As prioridades seguintes são:
1. Geocodificar cada unidade com confirmação de que o ponto corresponde ao número/endereço, para adicionar pinos precisos ao mapa.
2. Obter fotos reais das fachadas/ambientes, com fonte ou autorização, e não usar fotos ilustrativas.
3. Confirmar horários diretamente com estabelecimentos quando a fonte for diretório secundário.
4. Confirmar os dois registros sem contato e revisar as 67 candidatas pendentes.
5. Monitorar divergências entre endereços, filiais e nomes comerciais antes de fundir registros.

**Importante:** a verificação do banco, das permissões e da CI foi concluída. Não foi possível confirmar a renderização final do GitHub Pages por acesso HTTP externo nesta sessão; o código está no `main`, mas a checagem visual do domínio publicado deve ser feita em navegador.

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

---

## Enriquecimento visual, Instagram e localização — 12/12/2026

Esta seção atualiza os números da auditoria inicial acima, após o trabalho de enriquecimento.

### Estado atual do catálogo

Consulta de conferência ao Supabase:
- 229 academias publicadas e 2 rascunhos retidos.
- **57 de 229** com Instagram confirmado (Janaúba: 9; Montes Claros: 48).
- **5 unidades** com coordenadas geográficas específicas: Fox Trainner, Focco Academia Sports, Panobianco, Cross Training Delfino e Cosmo Fit.
- **22 unidades com imagem de capa**, **21 unidades com galeria** e **47 imagens somadas nas galerias**.
- 229 registros continuam com link de localização no Maps.
- Nenhuma coordenada inválida foi encontrada.

Os perfis Instagram só são apresentados como oficiais quando há correspondência de unidade/fonte. Nas demais fichas, o cartão apresenta um atalho de busca do nome + cidade no Instagram/Google, sem inventar um perfil. Nesta revisão foram adicionados, entre outros, `@gymprimejanauba`, `@academiafiqueemformamoc`, `@academia_inovefit`, `@movimentogenuinatraining` e `@crossfitzero38`, cada um associado a página oficial/parceiro com endereço correspondente.

### Recursos adicionados ao site

- Botão “Usar minha localização”, acionado apenas por clique e sujeito à permissão do navegador.
- A posição do visitante permanece no navegador; não é enviada nem gravada no Supabase.
- Distância calculada em linha reta para unidades com coordenadas exatas, com opção “Mais próximas de mim”.
- Botão “Como chegar”: abre rota no Google Maps com coordenadas quando disponíveis; sem coordenadas, procura o estabelecimento pelo nome e endereço.
- Instagram oficial ou atalho de pesquisa quando o perfil ainda não foi confirmado.
- Mapa e lista de locais sem pino exato nas duas páginas de cidade.
- Imagem padrão ilustrada com identificação explícita quando a unidade não tem foto.
- Fallback visual quando uma imagem externa não carrega.

### Fontes e cautela de localização

As fotos novas foram obtidas de galerias públicas associadas a unidades específicas, incluindo páginas oficiais de parceiros Wellhub/TotalPass e páginas de diretórios locais. A associação foi feita por nome comercial e endereço/número; a fonte foi registrada em `origem_dados` no cadastro. As fotos de diretórios não devem ser descritas como material oficial da própria academia. A disponibilidade pública do arquivo não comprova licença de republicação: antes de uso comercial, confirme os termos do parceiro/diretório ou obtenha autorização da academia. O ideal é substituir progressivamente por fotos fornecidas diretamente pelas unidades. Nesta rodada também foram adicionadas galerias oficiais TotalPass da I9 (5 imagens) e Movimento Genuína (7 imagens), além de 3 imagens da seção de estrutura do site oficial CrossFit Zero38. O total acumulado atual considera 47 imagens nas 21 galerias.

Três coordenadas foram acrescentadas individualmente após cruzar endereço e fonte:
- Panobianco — Rua Mestre Janjão, 300, Montes Claros.
- Cross Training Delfino — Av./Rua Neco Delfino, 1034, Montes Claros.
- Cosmo Fit — Rua Porto Rico, 214, Montes Claros.

As coordenadas anteriores de Fox Trainner e Focco Academia Sports foram mantidas. A distância apresentada é **em linha reta**, não a quilometragem de um trajeto rodoviário. O botão “Como chegar” encaminha ao Google Maps para calcular a rota.

### Limite da base cartográfica

O workflow de enriquecimento OpenStreetMap foi executado com sucesso no run `49001229298`, mas a cobertura da fonte estava incompleta:
- Montes Claros: 4 objetos retornados, sem correspondência de unidade nomeada/endereço completo que pudesse ser associada com segurança.
- Janaúba: 0 objetos retornados.
- Nenhuma coordenada foi atribuída por essa execução automática.
- Nenhuma academia nova foi inserida, porque o workflow foi executado com `CRIAR_NOVOS_RASCUNHOS=false`.

Portanto, 224 das 229 academias ainda não têm coordenadas exatas. O mapa mantém essas unidades em uma lista de endereços; o site não coloca pinos aproximados no centro da cidade.

### Validação e publicação

- Código integrado à branch `main`.
- CI de validação no commit `6d0d5b71aff882b0f1c95ffaf088fc668108c04b`: sucesso (run `49001229524`).
- Enriquecimento OSM: execução concluída com sucesso, mas sem correspondências suficientes (run `49001229298`).
- GitHub Pages: build e deployment concluídos com sucesso para esse commit (run `49001228979`).

O trabalho visual/localização foi aplicado ao banco e ao código. A inspeção visual manual em dispositivo real (incluindo concessão de localização) ainda é recomendada; o cálculo em linha reta só pode ser exercitado quando o visitante autorizar o navegador.

# Supabase — BuscaAcademias

## Projeto conectado

- Project ref: `bsihmwcnixszgiaovbnf`
- Região: `sa-east-1` (São Paulo)
- PostgreSQL: 17
- Plano atual da organização: Free

## Tipos gerados

`database.types.ts` foi gerado diretamente do schema público remoto. Ele descreve as tabelas `academias`, `academias_candidatas_cnpj` e `avaliacoes`.

Depois de uma alteração no schema, atualize com:

```bash
supabase login
supabase link --project-ref bsihmwcnixszgiaovbnf
supabase gen types typescript --linked --schema public > supabase/database.types.ts
```

## Histórico remoto de migrations

O Supabase remoto registra estas migrations:

- `20261212142520_secure_admin_access_and_query_indexes`
- `20261212142555_refine_public_and_admin_rls_policies`
- `20261212142644_tighten_data_api_table_and_sequence_grants`

As migrations foram aplicadas diretamente no projeto remoto durante a estabilização. O repositório ainda não contém uma baseline completa e reproduzível de todo o schema anterior a elas. Por isso:

- **Não execute `supabase db push` nem `supabase db reset --linked` por enquanto.**
- Faça a captura da baseline com o Supabase CLI em ambiente local e revise o diff antes de registrar a história local.
- Não coloque dados reais, usuários de Auth, chaves, tokens ou senhas em migrations ou arquivos versionados.
- A atribuição de `app_metadata.role = admin` é específica da conta administradora de produção e deve ser provisionada separadamente em cada ambiente, por um caminho administrativo confiável.

## Fluxo recomendado de captura da baseline

1. Instale o Supabase CLI e Docker em uma máquina de desenvolvimento.
2. Execute `supabase login` e `supabase link --project-ref bsihmwcnixszgiaovbnf`.
3. Confira `supabase migration list --linked` e compare com as três versões acima.
4. Use `supabase db pull` para gerar a captura do schema remoto.
5. Revise o SQL gerado, especialmente extensões, funções, event triggers, políticas RLS, grants e Storage.
6. Teste a reconstrução apenas em um banco local descartável com `supabase start` e `supabase db reset`.
7. Só depois reconcilie os arquivos e a história de migrations. Não use `--linked` em comandos destrutivos.


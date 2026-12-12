# Segurança do Supabase Auth

## Proteção contra senhas vazadas

O Advisor aponta `auth_leaked_password_protection`. A organização do BuscaAcademias está atualmente no plano **Free**. Segundo a documentação oficial do Supabase, a verificação de senhas vazadas com Have I Been Pwned está disponível somente no plano Pro ou superior.

Portanto, não é possível habilitar esse recurso no plano atual. Não existe migration SQL que substitua essa configuração de Auth.

Quando houver upgrade para Pro:

1. Abra o projeto BuscaAcademias no Supabase Dashboard.
2. Acesse **Authentication → Sign In / Providers → Email**.
3. Ative **Prevent use of leaked passwords**.
4. Salve a configuração.
5. Execute novamente o Security Advisor e confirme que o alerta desapareceu.

Documentação oficial: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection

Enquanto permanecer no Free, mantenha senha forte e exclusiva para a conta administradora. A proteção HaveIBeenPwned continuará sendo uma pendência do plano, não uma falha que possa ser corrigida por SQL.

## Atualização da sessão de administrador

A função `admin` foi atribuída a `app_metadata` no servidor. Depois dessa alteração, a sessão/JWT já aberto no navegador pode continuar sem a nova claim até ser renovado.

Para renovar:

1. Abra o painel administrativo.
2. Clique em **Sair**.
3. Entre novamente com a conta administradora.

O login e a autorização são verificados no cliente e, principalmente, pelas políticas RLS no banco. Não compartilhe senha, chave secreta ou token de acesso.


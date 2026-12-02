-- =============================================================================
-- TxS Finances • Privilégios mínimos para os papéis da API
-- O padrão do Supabase dá TRUNCATE, TRIGGER e REFERENCES em toda tabela do public para
-- anon e authenticated. O app não usa nenhum deles e o TRUNCATE nem passa pelo RLS.
-- Hoje a API (PostgREST) não oferece esses comandos, mas é uma porta a menos.
-- Vale para as tabelas atuais e para as que forem criadas depois.
-- =============================================================================
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, trigger, references on tables from anon, authenticated;

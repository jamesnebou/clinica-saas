-- Executar somente no SQL Editor do projeto ojmszqqxnvmvudhzzzgo.
WITH targets(name) AS (VALUES ('system_announcements'), ('system_announcement_reads'))
SELECT
  t.name AS tabela,
  (SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version='20261210120000') AS registros_no_historico,
  c.oid IS NOT NULL AS tabela_existe,
  c.relrowsecurity AS rls_ativa,
  (SELECT jsonb_agg(jsonb_build_array(column_name,data_type) ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema='public' AND table_name=t.name) AS colunas,
  (SELECT jsonb_agg(jsonb_build_array(policyname,roles,cmd)) FROM pg_policies WHERE schemaname='public' AND tablename=t.name) AS policies,
  (SELECT jsonb_agg(jsonb_build_array(grantee,privilege_type) ORDER BY grantee,privilege_type) FROM information_schema.table_privileges WHERE table_schema='public' AND table_name=t.name AND grantee IN ('anon','authenticated','service_role','PUBLIC')) AS grants_api,
  (SELECT count(*) FROM information_schema.columns WHERE (table_schema,table_name,column_name) IN (('auth','users','id'),('public','clinicas','id')) AND data_type='uuid') AS dependencias_uuid_de_2,
  to_regprocedure('gen_random_uuid()') IS NOT NULL AS gerador_uuid_disponivel
FROM targets t LEFT JOIN pg_class c ON c.oid=to_regclass('public.'||t.name);

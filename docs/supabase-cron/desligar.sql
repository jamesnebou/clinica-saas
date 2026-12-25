-- Para todas as rotinas agendadas pelo Supabase. Nao apaga dados das clinicas.
select cron.unschedule(jobname) from cron.job where jobname like 'nexawi-%';

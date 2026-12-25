-- Ultima execucao de cada rotina, falhas das ultimas 24 horas e respostas do site (o pg_net guarda cerca de 6 horas).
select jsonb_pretty(jsonb_build_object(
  'rotinas', (select jsonb_agg(jsonb_build_object('nome', j.jobname, 'horario', j.schedule, 'ligada', j.active,
      'ultima', d.start_time, 'resultado', d.status, 'mensagem', left(d.return_message, 120),
      'falhas_24h', (select count(*) from cron.job_run_details f where f.jobid = j.jobid and f.status = 'failed' and f.start_time > now() - interval '24 hours')) order by j.jobname)
    from cron.job j left join lateral (select * from cron.job_run_details x where x.jobid = j.jobid order by x.start_time desc limit 1) d on true
    where j.jobname like 'nexawi-%'),
  'respostas', (select jsonb_agg(r) from (select status_code, timed_out, count(*) quantas, max(created) ultima, max(left(error_msg, 100)) erro
    from net._http_response group by 1, 2) r)
)) as situacao;

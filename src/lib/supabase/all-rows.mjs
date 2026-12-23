// O banco devolve no máximo 1.000 linhas por consulta; listas completas precisam ser lidas em páginas.
export async function readAllRows(buildQuery, { pageSize = 1000, maxPages = 20 } = {}) {
  const rows = [];
  for (let page = 0; page < maxPages; page += 1) {
    const { data, error } = await buildQuery().range(page * pageSize, (page + 1) * pageSize - 1);
    if (error) return { data: rows, error };
    rows.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return { data: rows, error: null };
}

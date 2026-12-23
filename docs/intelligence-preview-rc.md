# Candidata da NexaWi Intelligence: publicação e homologação

Escopo: `jamesnebou/clinica-saas`, branch `integration/intelligence-release-candidate`, equipe Vercel `jamesnebous-projects`, projeto `clinica-saas` (`prj_lRl19yfwv39DJHSsiJHWsSXkpy16`). Não usar Production, domínio oficial, conta de cliente real nem chamadas ao modelo.

## Matriz de paridade

A conta Demo entra no mesmo dashboard, CRM e Agenda que uma clínica comercial. As verificações usam a fixture real do demo e uma clínica comercial fictícia, sem banco. “Compartilhado” abaixo identifica alcance no código, não um teste em produção.

| Problema | Causa e alcance | Correção e verificação local |
| --- | --- | --- |
| Prazo -3h | datetime-local sem fuso na RPC; compartilhado | CRM usa `optionalClinicDeadline` e exibe no fuso cadastrado; testes de 10h, 22h, UTC no dia seguinte, Bahia/Manaus e data impossível. |
| Tema sobre o X | Botão flutuante acima do painel; compartilhado | Camada do tema rebaixada e ocultada quando há overlay do CRM; acionamento do controle Fechar e contrato CSS. |
| Cartão deformado | Escala do retângulo de destino aplicada à origem; compartilhado | Origem imóvel durante o arraste, DragOverlay separado; teste injeta escala superior a 25 e verifica estilo da origem. |
| Queda em outra coluna | Duas rolagens e fallback geométrico para ponteiro fora da coluna; compartilhado | Um controlador com margem lateral de 5%; teste de ausência de alvo e fallback de teclado. Validar sensação do arraste em navegador. |
| Agendar sem cliente | Agenda não consumia o contexto do link; compartilhado | Pré-seleção limitada às opções da clínica, vínculo condicionado a Agenda + CRM, cliente e oportunidade. Testes de página e autorização, com rejeição de outra clínica/cliente. Uma falha ao vincular após a criação informa que a reserva já existe. |
| Vencidos x próxima ação | Fixture mantinha próxima ação concluída; a tela compartilhada também recalculava o contador sobre um lote limitado e guardava cartões desatualizados | Fixture limpa as datas moderna/legada, quadro aceita nova resposta do servidor e usa o indicador do workspace (RPC quando disponível). Testes de concluída versus pendente e próximo prazo. |
| Códigos em inglês | Códigos persistidos eram exibidos literalmente em ambas as contas | Funções comuns do CRM para atividades, eventos e status. Testes de rótulos no painel. |
| “duracao” | Texto estático da Agenda compartilhada | Texto e demais acentos corrigidos no formulário; testes da página em ambos os contextos. |
| Motivos de perda repetidos | Vocabulário da fixture divergia do seed comercial; não há evidência do mesmo defeito no seed padrão | Fixture usa os motivos canônicos, preservando IDs e cadastros personalizados. Testes dos motivos e das opções exibidas; sem deduplicação de registros reais. |

Os testes automatizados de componente não são homologação visual autenticada. Antes de aceitar o Preview, testar desktop e mobile: abrir e fechar a oportunidade, arrastar via alça, soltar sobre e fora de uma coluna, trocar data na Agenda, confirmar cliente/procedimento e verificar vínculo com uma reserva sintética.

## Preflight do banco e das identidades

1. No SQL Editor do Supabase, confirmar o ref **ojmszqqxnvmvudhzzzgo**. Executar apenas [o diagnóstico](./staging-comunicados-readonly.sql). É um único SELECT sobre catálogos e histórico, sem leitura de clientes. Não executar o arquivo de migration.
2. Esperado: uma entrada `20261210120000`, ambas as tabelas presentes, RLS ativa, FKs dependentes de duas colunas UUID e gerador UUID disponível. Comparar colunas, policies e grants com o SQL versionado. O previsto é nenhum acesso de anon/authenticated, grants limitados de service_role; não liberar acesso amplo para resolver PGRST205.
3. Se o histórico existir e faltar objeto, ou o inverso, parar. Se tudo faltar, pedir autorização específica para aplicar a migration única. Se tudo existir, verificar exposição/cache PostgREST com uma leitura administrativa limitada; não reaplicar nem reparar histórico. Nunca desligar TLS.
4. Após autorização de criação em staging, usar o cadastro e convites normais com e-mails controlados pelo administrador. Manter owner A na clínica sintética A. Criar clínica fictícia B com owner B exclusivo e habilitação de teste elegível no Preview; convidar colaborador restrito somente na A. Conferir associação ativa, papel, capacidades e permissões no painel. Sem contas pessoais, senhas via SQL ou tokens copiados.
5. Usar perfis de navegador separados e login normal. Não usar a rota de reset da Demo para obter sessão. Verificar que cada owner só vê dados fictícios da própria clínica, que o colaborador não usa IA nem módulos negados e que revogação/revalidação limpa o contexto. Somente metadados sanitizados. Não fazer geração real.

## Publicação futura, somente após autorização

1. Confirmar branch e SHA aprovados, worktree limpa e estado do remoto. Conferir que o `vercel.json` **do próprio SHA** contém `git.deploymentEnabled["integration/intelligence-release-candidate"] = false`, sem regra concorrente. Não criar a referência apontando primeiro para um commit antigo. Verificar que o repositório/projeto e a branch de Production continuam corretos e que não existe CI externo disparando deploy por conta própria.
2. Publicar somente o SHA aprovado em `refs/heads/integration/intelligence-release-candidate` com push normal, sem tags nem force. Conferir a referência e a ausência de deployment automático. Se houver build inesperado, interromper, não reexecutar e não promover.
3. Configurar **Preview desta branch**, não o Preview geral: URL, anon key e credencial administrativa do ref de staging, modelo `openai/gpt-4.1-mini`. Confirmar OIDC do projeto e ausência de credenciais Production. Não imprimir valores. Resolver os gates de banco e identidades acima antes de iniciar o build remoto de homologação.
4. Em Vercel > clinica-saas > Deployments > Create Deployment, informar o SHA exato, escolher a branch candidata e conferir Preview. Não escolher Production nem atribuir domínio. Se a plataforma não preservar a associação com a branch, parar.
5. Conferir SHA/branch, target Preview, `STAGING_ADMIN_CREDENTIAL_CHECK: PASS`, compilação, prerender e READY; verificar que nenhum alias Production mudou. Homologar com as contas fictícias, sem chamadas ao Gateway.

Referências: [controle de builds Git por branch](https://vercel.com/docs/project-configuration/git-configuration#git.deploymentenabled) e [deployment manual por referência Git](https://vercel.com/docs/git#creating-a-deployment-from-a-git-reference).

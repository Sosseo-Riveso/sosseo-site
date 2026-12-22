/* ==========================================================================
   SOSSEO — Registro central de sites monitorados
   --------------------------------------------------------------------------
   Fonte única para os painéis (/painel-leads/ e /painel-geral/).

   SEGURANÇA
   - Nenhum token, senha ou segredo vive neste arquivo (ele é público e vai
     para o deploy). Os tokens de leitura de cada site são digitados pelo
     operador e ficam APENAS no localStorage do navegador, na chave
     `sosseo_site_token_<key>`.
   - `auth`: 'public'  -> endpoint aberto (sem token)
             'bearer'  -> exige `Authorization: Bearer <token>` no GET
             'token'   -> exige `?token=<token>` ou header `x-crm-token`
   - A consulta é somente leitura: o painel nunca grava no site de origem.
   - `tokenEnv`: nome da variável/secret do Cloudflare do PRÓPRIO site que
     guarda o token de leitura (`PAINEL_TOKEN` nos Câmbios, `CRM_TOKEN` na
     Baden). Serve apenas para orientar o operador no 🔑 — nenhum valor aqui.

   VERIFICAÇÃO DE AUTH (30/11/2026, GET sem credencial em cada endpoint):
   - 401 (protegidos): cambio-campinas, cambio-osasco, cambio-piracicaba, baden
   - 200 (abertos):    mecanica-campinas, mecanica-osasco, portal-molde,
                       psicanalise, fgcar, sosseo
   Os `auth` abaixo refletem essa medição. Os painéis tentam a leitura mesmo sem
   token: se um site for protegido depois, aparece o aviso "credencial não
   configurada" na coluna, em vez de uma coluna vazia silenciosa.

   COMO ADICIONAR UM SITE
   1. Inclua um objeto no array abaixo (key única, em kebab-case).
   2. Informe `leadsApi` (endpoint que devolve JSON com { leads: [...] }).
   3. Se o endpoint exigir token, use auth 'bearer' ou 'token' e informe `tokenEnv`.
   4. `painelUrl` é o CRM interno do próprio site (botão "CRM do site ↗").
   ========================================================================== */

window.SOSSEO_SITES = [
  {
    key: 'cambio-campinas',
    nome: 'Câmbio Automático Campinas',
    abrev: 'Câmbio Campinas',
    segmento: 'Centro técnico de transmissões',
    dominio: 'cambioautomaticocampinas.com.br',
    siteUrl: 'https://cambioautomaticocampinas.com.br/',
    painelUrl: 'https://cambioautomaticocampinas.com.br/painel-leads.html',
    leadsApi: 'https://cambioautomaticocampinas.com.br/api/triagem',
    auth: 'bearer',
    tokenEnv: 'PAINEL_TOKEN'
  },
  {
    key: 'cambio-osasco',
    nome: 'Câmbio Automático Osasco',
    abrev: 'Câmbio Osasco',
    segmento: 'Centro técnico de transmissões',
    dominio: 'cambioautomaticoosasco.com.br',
    siteUrl: 'https://cambioautomaticoosasco.com.br/',
    painelUrl: 'https://cambioautomaticoosasco.com.br/painel-leads.html',
    leadsApi: 'https://cambioautomaticoosasco.com.br/api/triagem',
    auth: 'bearer',
    tokenEnv: 'PAINEL_TOKEN'
  },
  {
    key: 'cambio-piracicaba',
    nome: 'Câmbio Automático Piracicaba',
    abrev: 'Câmbio Piracicaba',
    segmento: 'Centro técnico de transmissões',
    dominio: 'cambioautomaticopiracicaba.com.br',
    siteUrl: 'https://cambioautomaticopiracicaba.com.br/',
    painelUrl: 'https://cambioautomaticopiracicaba.com.br/painel-leads.html',
    leadsApi: 'https://cambioautomaticopiracicaba.com.br/api/triagem',
    auth: 'bearer',
    tokenEnv: 'PAINEL_TOKEN'
  },
  {
    key: 'baden',
    nome: 'Baden Rodas e Pneus',
    abrev: 'Baden Pneus',
    segmento: 'Centro automotivo (2 unidades em Campinas)',
    dominio: 'badenrodasepneus.com.br',
    siteUrl: 'https://badenrodasepneus.com.br/',
    painelUrl: 'https://badenrodasepneus.com.br/painel-leads.html',
    leadsApi: 'https://badenrodasepneus.com.br/api/lead',
    auth: 'token',
    tokenEnv: 'CRM_TOKEN'
  },
  {
    key: 'mecanica-campinas',
    nome: 'Mecânica Campinas',
    abrev: 'Mecânica Campinas',
    segmento: 'Oficina mecânica',
    dominio: 'mecanicacampinas.com.br',
    siteUrl: 'https://mecanicacampinas.com.br/',
    painelUrl: 'https://mecanicacampinas.com.br/painel-leads.html',
    leadsApi: 'https://mecanicacampinas.com.br/api/triagem',
    auth: 'bearer',
    tokenEnv: 'PAINEL_TOKEN'
  },
  {
    key: 'mecanica-osasco',
    nome: 'Mecânica Osasco',
    abrev: 'Mecânica Osasco',
    segmento: 'Oficina mecânica',
    dominio: 'mecanicaosasco.com.br',
    siteUrl: 'https://mecanicaosasco.com.br/',
    painelUrl: 'https://mecanicaosasco.com.br/painel-leads.html',
    leadsApi: 'https://mecanicaosasco.com.br/api/triagem',
    auth: 'bearer',
    tokenEnv: 'PAINEL_TOKEN'
  },
  {
    key: 'fgcar',
    nome: 'FG Car Funilaria e Pintura',
    abrev: 'FG Car Osasco',
    segmento: 'Funilaria e pintura',
    dominio: 'funilariaosasco.com.br',
    siteUrl: 'https://funilariaosasco.com.br/',
    painelUrl: 'https://funilariaosasco.com.br/painel-leads.html',
    leadsApi: 'https://sosseo-crm.sosseosites.workers.dev/api/fgcar-leads',
    auth: 'bearer',
    tokenEnv: 'PAINEL_TOKEN'
  },
  {
    key: 'portal-molde',
    nome: 'Portal Molde Injeção',
    abrev: 'Portal Molde Injeção',
    segmento: 'Indústria B2B (moldes e injeção plástica)',
    dominio: 'portalmoldeinjecao.com.br',
    siteUrl: 'https://portalmoldeinjecao.com.br/',
    painelUrl: 'https://portalmoldeinjecao.com.br/painel-leads.html',
    leadsApi: 'https://portalmoldeinjecao.com.br/api/triagem',
    auth: 'bearer',
    tokenEnv: 'PAINEL_TOKEN'
  },
  {
    key: 'psicanalise',
    nome: 'Psicanálise Alma e Luz',
    abrev: 'Psi Alma e Luz',
    segmento: 'Saúde e terapia online',
    dominio: 'psicanalisealmaeluz.com.br',
    siteUrl: 'https://psicanalisealmaeluz.com.br/',
    painelUrl: 'https://psicanalisealmaeluz.com.br/painel-leads.html',
    leadsApi: 'https://psicanalisealmaeluz.com.br/api/triagem',
    auth: 'bearer',
    tokenEnv: 'PAINEL_TOKEN'
  },
  {
    key: 'sosseo',
    nome: 'SOSSEO (Agência)',
    abrev: 'SOSSEO',
    segmento: 'Agência — sosseo.com.br',
    dominio: 'sosseo.com.br',
    siteUrl: 'https://sosseo.com.br/',
    painelUrl: 'https://sosseo.com.br/painel-leads/',
    leadsApi: 'https://sosseo-crm.sosseosites.workers.dev/api/leads',
    auth: 'public'
  }
];

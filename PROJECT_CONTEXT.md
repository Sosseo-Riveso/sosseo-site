# PROJECT_CONTEXT — SOSSEO (sosseo.com.br)

> Documento de contexto do projeto para pessoas e agentes de IA.
> Última atualização: 04/12/2026 · Complementa `.clinerules` e `PROGRESS.md`.

---

## 1. O que é o projeto

Site institucional e blog técnico da **SOSSEO — Criação de Sites, SEO e Posicionamento
Digital**, agência brasileira de *Engenharia de Demanda Orgânica*. O site é 100% estático
(export do WordPress, sem build) e é a principal vitrine comercial da agência.

| Item | Valor |
|---|---|
| Domínio | https://sosseo.com.br/ |
| Repositório | `Sosseo-Riveso/sosseo-site` (branch `main`) |
| Hospedagem | Cloudflare Workers Static Assets (`wrangler.json` → worker `sosseo-site`) |
| Deploy | `npx wrangler deploy` (ou push na `main`, conforme integração ativa) — último: Version ID `ad806f7c-02e5-468a-be2b-8b33d6753ba7`, commit `1406f7b` (01/12/2026) |
| Backend de leads | Worker `sosseo-crm` → `https://sosseo-crm.sosseosites.workers.dev/api/*` |
| Sem build | HTML/CSS/JS puros; `publicar-artigo.mjs` é o único script de publicação; `scripts/seo_checker.py` e `scripts/geo_checker.py` (locais, ignorados no git/deploy) auditam SEO e GEO |
| WhatsApp comercial | **+55 11 97469-5663** (`5511974695663`) |
| Unidades | Osasco/Grande SP e Campinas/SP |
| CNPJ | 26.787.198/0001-99 |

---

## 2. Público-alvo (a régua de tudo que é escrito)

O site fala com **dois públicos**, sempre em tom técnico e consultivo:

### 2.1 Industrial B2B (núcleo estratégico)
- **Quem decide:** dono, diretor industrial, gerente comercial, engenheiro de processos,
  comprador técnico (supply chain), responsável por homologação de fornecedores.
- **Segmentos:** usinagem CNC, ferramentaria/matrizaria, injeção plástica, caldeiraria,
  equipamentos industriais, autopeças, metalurgia.
- **Dor:** ociosidade fabril, guerra de preços, dependência de 2–3 clientes grandes,
  ciclo de vendas longo, CAC alto, concorrência que só aparece em feiras.
- **O que ele busca no Google:** "usinagem CNC 5 eixos", "fornecedor de moldes",
  "injeção plástica sob demanda", "RFQ", "tolerância DIN ISO 2768", "homologação de
  fornecedor". Vocabulário dele: RFQ, hora-máquina, STEP/IGES, NDA, tolerância
  micrométrica, payback, CAPEX.
- **Objetivo do conteúdo:** gerar RFQ qualificada e posicionar a fábrica como
  especialista antes do primeiro contato comercial.

### 2.2 Local / alto ticket (frente automotiva e serviços)
- Oficinas mecânicas, funilaria e pintura, estética automotiva, clínicas e serviços
  especializados que precisam dominar o Local Pack e o Google Perfil da Empresa.
- **Dor:** dependência de seguradora, pátio vazio, cliente de ticket baixo,
  concorrente mal avaliado aparecendo na frente.

---

## 3. Identidade visual (paleta e tipografia)

### 3.1 Paleta

| Papel | Cor | Uso |
|---|---|---|
| Azul institucional | `#0A3D91` | fundo dos banners, cards de CTA |
| Azul profundo | `#031146` / `#03184A` | início dos degradês, fundos escuros |
| Azul elétrico | `#1132E0` | núcleo do degradê radial do banner |
| Azul escuro do menu | `#0F1985` | header/menu mobile |
| Amarelo destaque | `#FCB900` | texto em destaque sobre azul, ícones, números |
| Dourado suave | `#F1B73A` / `#E3BE59` | títulos de submenu e rodapé |
| Verde CTA | `#0E6606` | botão "Consultoria Gratuita" da sidebar |
| Verde WhatsApp | `#25D366` | ícone/botão de WhatsApp |
| Verde sucesso | `#22C55E` | variação clara de CTA |
| Branco | `#FFFFFF` | texto sobre azul, cards |
| Cinza claro | `#F5F5F5` / `#E5E5E5` | fundos, bordas, FAQ |
| Texto | `#3A3A3A` / `#4B4F58` | corpo de texto padrão |
| Texto forte | `#0F172A` | títulos e corpo de alto contraste |
| Link padrão (Astra) | `#0170B9` | links no corpo do texto |

**Regras da marca:** degradê sempre do azul profundo para o azul elétrico; amarelo
apenas como destaque (nunca em blocos grandes); verde reservado para ação
(consultoria/WhatsApp). O vermelho `#ea5959` que existe no CSS inline do WordPress é
**resíduo** e não pode aparecer no site publicado.

### 3.2 Tipografia
- **Títulos:** `Lato` (600/700), sans-serif.
- **Corpo:** `Lora` (400), serif — legibilidade de leitura longa.
- Tamanho base `18px`, escala `html { font-size: 112.5% }`.
- Container de conteúdo: `1400px` (Astra `--ast-normal-container-width`).

---

## 4. Estrutura do site (estática, espelho do WordPress)

```
sosseo/
├── index.html                     # Home (580 KB — export WP, cuidado ao editar)
├── <slug-do-post>/index.html      # 60 diretórios com página própria
├── category/<slug>/index.html     # arquivos de categoria (7 categorias)
│     marketing-industrial-b2b · seo-para-empresas · google-perfil-de-empresas
│     google-ads · trafego-pago · marketing · novos-sites-sosseo
├── author/                        # arquivo de autor (SOSSEO / ivessosseo)
├── posicionamento-industrial-b2b/ # LP principal da frente industrial
├── lp-criacao-de-sites/ · lp-anuncios-google/   # landing pages de conversão
├── calculadoraoficinas/ · calculadoras-b2b/     # calculadoras interativas
├── painel-leads/                  # CRM comercial SOSSEO (Kanban)
├── painel-geral/                  # CRM geral (agrega leads dos 8 sites)
├── wp-content/
│   ├── themes/astra/              # CSS/JS do tema (main.min.css, menu-animation)
│   ├── themes/astra-child/        # style.css → TODAS as correções visuais nossas
│   ├── plugins/                   # Kadence, Elementor, Fluent Forms, Accordion…
│   └── uploads/<ano>/<mês>/       # 760 imagens (~48 MB) usadas nos posts
├── wp-includes/                   # block-library, jQuery (dependências)
├── _headers · _redirects          # cache, segurança e 301 (Cloudflare)
├── robots.txt · sitemap*.xml      # indexação
├── llms.txt · llms-full.txt       # GEO — contexto para LLMs/IA generativa
├── publicar-artigo.mjs            # publica artigo + sitemaps + llms + card categoria
├── template-post-padrao.html      # template de referência de artigo
├── design/esboco-layout-post.html # esboço visual do layout (desktop/mobile)
├── .assetsignore · .gitignore · .clineignore · .clinerules
└── PROJECT_CONTEXT.md · PROGRESS.md
```

---

## 5. Anatomia de um artigo (o que não pode variar)

1. **`<head>` SEO** — title, description, canonical, robots, OpenGraph (JPG 1200×630),
   Twitter Card, JSON-LD `Article` + `FAQPage` + `BreadcrumbList`, GA4 `G-ZZMDPL7644`
   (Consent Mode v2) e Meta Pixel.
2. **Banner do topo (H1)** — 1 coluna, fundo `radial-gradient` azul, H1 branco ~29 px,
   subtítulo amarelo, linha "Atualizado em · Por SOSSEO · Categoria".
3. **Respiro de 28 px + H2 com a palavra-chave** antes do primeiro parágrafo.
4. **Banner de 2 colunas** (`.kb-row-layout-id3642_92aa72-10`): grid `55fr / 45fr`,
   overlay azul + sombra azul, texto "Eu crio SITES Otimizados para APARECER no GOOGLE",
   botão verde de WhatsApp e imagem à direita. Em ≤767 px vira 1 coluna (imagem primeiro).
5. **Corpo do artigo** — H2/H3 semânticos, parágrafos curtos, listas, tabela comparativa,
   imagens 1:1 com legenda técnica.
6. **Card `⚡ Conclusão Estratégica (Takeaway)`** — coluna Kadence com
   `.kb-section-has-overlay` (degradê azul via `::before`), CTA final.
7. **Bloco do autor + marca SOSSEO + mapa**.
8. **Barra lateral** (`#secondary`, 300 px) alinhada ao topo do artigo: Índice (TOC),
   card "Não Sabe Como Iniciar?" (degradê azul) + botão verde "Consultoria Gratuita",
   banner de contato.
9. **Posts relacionados** e **rodapé** (contato, endereço, links legais, copyright).

O arquivo de referência é `template-post-padrao.html`; o template mestre usado pelo
script é `como-vender-usinagem-sem-guerra-de-precos/index.html`.

---

## 6. CTAs e conversão

| CTA | Onde | Destino |
|---|---|---|
| "Só Chamar WhatsApp para uma Consultoria" | banner de 2 colunas | `api.whatsapp.com/send?phone=5511974695663` |
| "Consultoria Gratuita" (verde) | sidebar | mesmo WhatsApp |
| Card Takeaway | fim do artigo | `/posicionamento-industrial-b2b/` ou `/contato/` |
| Formulário de contato | `/contato/` | `POST /api/leads` (worker `sosseo-crm`) |
| Telefone | rodapé | `tel:+5511974695663` |

Os links de WhatsApp são **âncoras de conversão validadas**: texto, número e destino
não devem ser alterados sem pedido explícito.

---

## 7. Deploy, assets e cache

- `.assetsignore` controla o upload. **Nunca** excluir `wp-content/themes`,
  `wp-content/plugins`, `wp-includes`, `wp-content/uploads`, `_headers`, `_redirects`.
- Motivo histórico: excluir `plugins/` e `wp-includes/` derrubou o grid de 2 colunas,
  o degradê azul do banner e o estilo dos botões (CSS Kadence/block-library = 404).
- `_headers`: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` e
  `Cache-Control: public, max-age=31536000, immutable` para `/wp-content/*` e
  `/wp-includes/*`.
- `_redirects`: `/tecnica-para-preencherprodutos-google-perfil-empresa/*` →
  `/guia-produtos-google-perfil-empresa/` (301) e
  `/tag-do-google-e-pix-do-facebook/*` → `/tag-do-google-e-pixel-do-facebook/` (301).
- `vercel.json` é resquício da hospedagem anterior — ignorado pela Cloudflare.

---

## 8. SEO / GEO

- Sitemaps: `sitemap.xml`, `sitemap_index.xml`, `post/page/category/author-sitemap.xml`.
- `robots.txt` libera buscadores e IAs; `llms.txt` e `llms-full.txt` descrevem a
  entidade, os serviços e os artigos para motores generativos (GEO/AEO).
- Todo artigo é escrito para citação: definições curtas, listas, tabelas e FAQ com
  pares pergunta/resposta que alimentam o schema `FAQPage`.
- Guarda de domínio: script `sosseo-canonical-domain-guard` no `<head>` impede
  indexação de pré-visualizações em `github.io` e redireciona para o domínio real.

---

## 9. Analytics e rastreamento

- **Google Analytics 4:** `G-ZZMDPL7644`, instalado direto no `<head>` de todas as páginas
  públicas (bootstrap inline + 1 loader `gtag/js`), com **Consent Mode v2** e filtro de
  tráfego interno `?interno=sosseo`.
- **Meta Pixel:** `1189104682466848` (PageView), na home carregado após a primeira interação.
- **Banner de cookies:** `/js/consentimento-cookies-sosseo.js` — "Aceitar todos" /
  "Só o essencial" aplicam `gtag('consent','update')`; a revisão fica na Política de
  Privacidade (botão `#sosseoRevisarCookies`).
- **Eventos padrão:** `page_view` (config) e `generate_lead` (modal de WhatsApp e
  formulário), disparado uma única vez por contato.
- O container antigo do GTM (`GTM-MWBLQ22S`), o pixel `noscript` duplicado do
  PixelYourSite e o comentário `AccelerateWP` foram removidos em 18/11/2026.
  Não reintroduza: um único loader e um único `config` por página.

---

## 10. Painéis (CRM)

| Painel | URL | Função |
|---|---|---|
| CRM Geral | `/painel-geral/` | agrega leads de todos os sites da agência (1 coluna por site) |
| CRM SOSSEO | `/painel-leads/` | Kanban comercial da agência + módulo **🌐 Sites monitorados** |

- Autenticação no worker `sosseo-crm` (`POST /api/auth/login`) — **sem fallback local**.
- Chaves de sessão/dados no `localStorage`:
  `crm_geral_sosseo_session` e `crm_geral_sosseo_v2`.
- **Registro de sites:** `js/sites-sosseo.js` (`window.SOSSEO_SITES`) é a fonte
  única (nome, domínio, site, CRM do site, endpoint de leads e esquema de auth).
  Hoje: Câmbio Campinas/Osasco/**Piracicaba**, **Baden Rodas e Pneus**,
  Mecânica Campinas/Osasco, FG Car, Portal Molde Injeção, Psicanálise e SOSSEO.
- **`painelUrl`:** todos os quatro sites de Câmbio e a Baden apontam para o CRM
  interno do próprio site (`/painel-leads.html`), exibido no botão "CRM do site ↗".
- **`tokenEnv`:** identifica o secret de leitura no projeto Cloudflare de **cada
  site** — `PAINEL_TOKEN` nos Câmbios (Bearer) e `CRM_TOKEN` na Baden (`?token=`).
  É apenas orientação de UI; o valor continua sendo digitado pelo operador.
- **WhatsApp do lead (04/12/2026):** card do Kanban e tabela de leads por site
  têm botão para iniciar conversa com número novo. No desktop o painel dispara o
  evento `abrir-whatsapp-extensao` (`{ phone, text }`) consumido pela extensão
  privada do Chrome em `A Sites\extensao-whatsapp-leads` (fora do deploy), que
  reusa a aba do WhatsApp Web e navega pela rota interna `/send` sem duplicar aba
  e sem salvar contato; sem a extensão o painel cai no link
  `https://web.whatsapp.com/send?phone=…&text=…`, e no celular vai para
  `api.whatsapp.com`.
- **Consulta por site:** o módulo 🌐 Sites do `/painel-leads/` lê cada endpoint
  em modo somente leitura, mostra status, permite exportar CSV por site e nunca
  importa os leads de terceiros para o CRM da agência.
- **Tokens de leitura:** os endpoints dos sites de cliente exigem token
  (`Authorization: Bearer` nos Câmbios; `?token=` na Baden). O valor é
  digitado pelo operador e fica **apenas** no `localStorage`
  (`sosseo_site_token_<key>`). Nenhum token é versionado e o worker
  `sosseo-site` **não tem variáveis de ambiente**.
- **Indexação/cache:** `_headers` envia `X-Robots-Tag: noindex, nofollow,
  noarchive, nosnippet` e `Cache-Control: no-store` para `/painel-leads/*` e
  `/painel-geral/*`; `robots.txt` bloqueia as duas rotas. Os HTMLs também têm
  `<meta name="robots">` próprio.


---

## 11. Fluxos de trabalho

**Publicar artigo**
`node publicar-artigo.mjs ../Artigos/artigo-NN-slug.html --categoria=marketing-industrial-b2b`
→ cria `/<slug>/index.html`, copia imagens para `wp-content/uploads/2026/10/`,
atualiza sitemaps, `llms.txt`, `llms-full.txt` e o card da categoria.
Depois: `git add -A && git commit -m "..." && git push`.

**Corrigir layout**
1. Confirmar no site publicado qual CSS retorna 404 (DevTools → Network).
2. Verificar `.assetsignore`.
3. Só então criar fallback isolado em `astra-child/style.css`.

**Novo lead**
Formulário do site → `POST /api/leads` no worker `sosseo-crm` → aparece em
`/painel-leads/` e `/painel-geral/`.

---

## 12. Padrão editorial — SEO, GEO e escaneabilidade B2B

Regras herdadas das skills históricas da agência em
`c:\Users\Reinaldo\Desktop\SOSSEO_sites\.agent\`. O detalhamento executável está no
`.clinerules` (seções 7 e 11 a 15); aqui está o resumo de decisão.

### 12.1 Metadados obrigatórios (8 itens, nesta ordem)

| # | Item | Regra |
|---|---|---|
| 1 | Palavra-chave Principal | termo foco |
| 2 | Título SEO | ≤ 60 caracteres |
| 3 | Meta Descrição | ≤ 160 caracteres, com a palavra-chave |
| 4 | Resumo do Post (Excerpt) — rótulo literal `Resumo (Excerpt)` | ≤ 180 caracteres |
| 5 | `subtitulo_banner` (H2 do banner) | confirma a promessa do H1, sem repeti-lo |
| 6 | Slug / URL | `kebab-case`, igual à pasta e ao canonical |
| 7 | Opções de Títulos H1 Extras | mínimo 2 |
| 8 | **Conclusão Estratégica (Takeaway)** | **obrigatória e sempre a última** |

O item 8 é bloqueante: o `publicar-artigo.mjs` transforma o takeaway no card escuro
`⚡ Conclusão Estratégica` no fim do artigo e na síntese do `llms-full.txt`. Sem ele,
o artigo não é publicado. O bloco pronto está em `template-post-padrao.html`.

### 12.2 Escaneabilidade sem jargão
- Parágrafos de no máximo **2, 3 ou 4 linhas**; intertítulos descritivos (nunca
  "Introdução"/"Dicas"); listas e tabelas no lugar de blocos densos.
- Negrito só em conceito-chave — e em HTML sempre `<strong>`, nunca `**` do Markdown.
- Pull quote entre o 2º e o 3º parágrafo; pirâmide invertida (o 1º parágrafo já
  resolve a promessa do H1).
- Respiro de 28 px + H2 com a palavra-chave antes do primeiro parágrafo.
- Jargão proibido: "alavancar", "sinergia", "disruptivo", "game changer", "mindset",
  "mergulhe", "desvende", "soluções inovadoras", "360º".

### 12.3 SEO técnico e GEO
- **SEO:** E-E-A-T, 1 H1, schema `Article` + `BreadcrumbList` + `FAQPage`, canonical,
  sitemap, alt descritivo e Core Web Vitals (LCP < 2,5 s, INP < 200 ms, CLS < 0,1).
- **GEO:** cobrir o *query fan-out* (3–10 subconsultas) com blocos autossuficientes de
  40 a 70 palavras, entidades nomeadas e sem pronomes vagos; FAQ de 3–5 pares
  `h3` + `p`; data de atualização e autoria visíveis; `llms.txt`/`llms-full.txt`
  atualizados a cada publicação; crawlers de IA liberados no `robots.txt`.

### 12.4 Prospecção B2B (LinkedIn)
ICP de R$ 5 a 80 mi/ano (15–200 funcionários), cargos de diretoria industrial/comercial
em SP e região, cadência consultiva de 4 passos (nunca vender no 1º contato), prova
social com os cases Derplast e SN Equipamentos e destino final
`/posicionamento-industrial-b2b/`. É operação comercial — não altera o conteúdo do site.

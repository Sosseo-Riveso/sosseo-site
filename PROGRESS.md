# PROGRESS — SOSSEO (sosseo.com.br)

> Histórico de implementações e pendências do site.
> Formato: mais recente no topo. Ao concluir uma tarefa relevante, adicione uma linha
> aqui e atualize a data em `PROJECT_CONTEXT.md`.

**Status geral (02/11/2026):** site estático publicado na Cloudflare, 60 páginas com
`index.html`, 760 imagens no deploy, sitemaps + `llms.txt` ativos, CRMs em produção.
Migration WordPress (Turbocloud) → GitHub + Cloudflare em fase de teste/monitoramento.

**Afinador `/demo/afinador/` — ciclo encerrado (29/12/2026):** V.7.1 aprovada e validada no
celular em uso real, em produção (Version ID `faf49c41-2b89-40ad-9b97-0bd93f65ef75`, commit
`3125035`). Continua como ferramenta privada do SOSSEO: `noindex, nofollow, noarchive` no
`<meta robots>` do HTML e `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` em
`/demo/*` (`_headers`), fora de `sitemap.xml`, `llms.txt` e de qualquer link de página
pública. Sem pendências abertas e sem novas versões previstas — retomar somente com pedido
explícito.

---

## 📅 Histórico

### 2026-12-29 — `/demo/afinador/` V.7.1: corrige o travamento do ponteiro (nota fantasma + áudio suspenso)
- **Sintoma:** ao afinar uma corda o ponteiro parava, o afinador "exigia começar de novo" e
  não acompanhava a tarraxa. **Não foi o visual da V.7** (SVG/CSS sem efeito na lógica):
  reproduzido no sandbox — depois de uma leitura aguda (ex.: F6 = 1396,9 Hz, harmônico ou
  pinçada), ao tocar a corda grave E2 o afinador ficava preso em **"G6 +7 cents"
  (1574,2 Hz)**, com `lastFreq`/`lastAcceptedFreq` congelados em 1574,2 e o ponteiro parado
  em 8,2° — só destravava com "Parar/Iniciar".
- **Causa raiz:** a camada de lags curtos da V.6 (fator 1, busca 700–1600 Hz) olha só essa
  faixa; numa corda grave o NSDF é alto (~0,9) em **todos** os lags da janela e decresce
  monotonicamente, então o máximo caía na **borda esquerda** (lag 30 ≈ 1,57 kHz) e, como
  `detectPitch` caía no máximo global quando não havia máximo local, isso era aceito como
  nota (a clareza passava). A conferência na camada completa só rodava com diferença
  > 300 cents da última aceita — de 1397 para 1574 são 285 cents, então nunca disparava e a
  leitura fantasma se tornava a nova "última aceita", travando o ciclo. Sintoma extra: se o
  sistema suspendia o `AudioContext`, o laço nunca chamava `resume()` e ficava em hold.
- **Correções (visual da V.7 preservado):**
  1. `detectPitch`: janela de lags começa 2 lags antes do piso (`MAX_FREQ`) e **máximo na
     borda esquerda é rejeitado** (`bestLag <= minLag` → freq 0) — a nota fantasma não
     existe mais;
  2. `handleAnalysis`: a camada de decimação vem da última frequência **aceita**
     (`lastAcceptedFreq || lastFreq`); camada reduzida sem leitura refaz na completa; a
     conferência na camada completa roda também quando ainda não há leitura aceita;
  3. `clearReading()` zera `lastFreq`/`lastAcceptedFreq`/`lastClarity` — depois de
     `SILENCE_KEEP_MS` volta para a camada completa;
  4. **áudio suspenso religa sozinho:** o laço chama `resume()` a cada `RESUME_RETRY_MS = 700`
     e avisa no status ("O áudio do aparelho foi interrompido — religando…"), voltando ao
     texto normal quando o áudio retorna;
  5. selo "Afinada!" não prende com leitura fraca: `WEAK_LOCK_MS = 300` de clareza abaixo do
     limiar destrava o selo (a tela segue no hold normal).
- **Badge:** `V.7.1`.
- **Validação:** `node --check` OK; sandbox **66/66 PASS** (os 59 casos da V.6/V.7 + **T16**
  F6 → E2 volta para E2 em 900 ms em vez de travar em G6 + **T17** `resume()` chamado 3× em
  1,5 s, status "religando" e volta ao normal); diagnóstico S1/S1b/S2/S4 repetido depois da
  correção. `seo_checker.py` / `geo_checker.py` / `validar_ontologia.py` idênticos ao
  baseline (ontologia 100/100).
- **Deploy (29/12/2026):** `npx wrangler deploy` → worker `sosseo-site`, 2 assets alterados
  (`/demo/afinador/index.html` e `script.js`; `style.css` não mudou), Version ID
  `faf49c41-2b89-40ad-9b97-0bd93f65ef75`.
- **Concluído (29/12/2026):** aprovado e validado no celular em uso real (nota aguda → corda
  grave, tarraxa subindo e retomada após interrupção de áudio). **Ciclo do afinador encerrado
  nesta versão** — sem pendências abertas e sem novas versões previstas.

### 2026-12-29 — `/demo/afinador/` V.7: VU maior no celular e escala só com ticks dourados
- **Escala/arco:** `VU_RADIUS = 164` (era 132) no mesmo viewBox 320×190 e com o pivô
  **fixo** em (160,172) → o topo do arco sobe de y=40 para y=8 e o ponteiro cresce junto:
  `.vu-needle` 69,47% → **86,32%** da altura do VU e 4 → 5 px de largura; `.vu-pivot`
  22 → 24 px mantendo o centro (`bottom: calc(9.47% - 12px)`).
- **Sem faixa laranja:** `buildVu()` deixou de desenhar o trilho branco contínuo
  (`rgba(255,255,255,.10)`) e as duas faixas laranja (`rgba(255,138,91,.9)`) de grave/agudo.
  A escala agora tem só as **21 marcações** (de 5 em 5 cents) no tom do ponteiro
  (`rgba(255,215,0,.95)` nos maiores de 25 e `.55` nos menores), com o **tick central
  verde** e o marcador central verde da zona afinada (`#00ff88`, ±3 cents) preservados;
  rótulos ±25/±50/0 no raio 118 e legendas `♭ GRAVE` / `AGUDO ♯` em (40,170)/(280,170).
- **Largura no celular:** `@media (max-width: 479px)` — `.app` com 8 px de padding lateral
  e `.meter-panel` com 6 px (14 px de cada lado ≈ **92% da tela** em 360 px) e
  `.vu { max-width: 100% }`; no desktop `.vu { max-width: 420px }` e `margin-top: 0`
  (o arco maior já encosta na parte superior). `padding-top` do medidor 18 → 12 px no
  celular.
- **Preservado:** nota principal + selo "Afinada!", os blocos FREQUÊNCIA/DESVIO, a seção
  de cordas e o pivô continuam nas mesmas posições e ordem; toda a lógica da V.6 intacta
  (timer de 40 ms, portas em ms, hold, gate por envelope, decimação em 3 camadas, leitura
  livre, `.is-holding`, `#stateChip`, `#micNotice`, `.is-near`, deadband, guarda de oitava,
  onset, throttle do `aria-valuenow`).
- **Badge:** `V.7` no `demo/afinador/index.html`.
- **Validação:** `node --check` OK; teste de integração **59/59 PASS** com o `script.js`
  real em sandbox `vm` (fora do repo): os 51 casos da V.6 + 8 novos de geometria (sem
  laranja, sem trilho branco contínuo, 1 path verde em raio 164, 21 ticks sendo 20 dourados
  + 1 verde no topo em y=16,00, rótulos e legendas). `seo_checker.py` / `geo_checker.py` /
  `validar_ontologia.py`: **idênticos ao baseline** (ontologia 100/100).
- **Deploy (29/12/2026):** `npx wrangler deploy` → worker `sosseo-site`, 3 assets novos
  (`/demo/afinador/index.html`, `style.css`, `script.js`), Version ID
  `8175858b-033f-48e5-aed3-bf43577ae44b`; os três arquivos conferidos com SHA-256 igual ao
  local em `https://sosseo.com.br/demo/afinador/`.
- **Pendente:** conferir o visual no celular real (arco/ponteiro e margens laterais).

### 2026-12-29 — `/demo/afinador/` V.6: acabamento (centro firme, ataque, oitava, leitura livre)
- **Blindagem:** nada da V.5 foi desfeito — timer fixo de 40 ms (agora com 80 ms apenas no
  hold profundo), portas em ms, hold de 5 s + esmaecer em 400 ms, gate por envelope
  (meia-vida 700 ms, −24 dB, piso 0,003), decimação adaptativa, highpass 70 Hz e
  `ignoreUntil` do tom de referência continuam iguais.
- **1. Zona morta no centro (micro-tremor):** `EMA_ALPHA_STABLE 0.12 → 0.08`; deadband com
  histerese — `DEADBAND_ENTER_CENTS = 1,2` (trava em 0) e `DEADBAND_EXIT_CENTS = 2,0` (só
  sai acima disso), com o valor filtrado correndo por baixo para não atrasar a saída;
  `--angle` arredondado em 0,1° e só reescrito quando muda; Hz/cents só escritos quando o
  texto muda.
- **2. Detector de ataque (ler a sustentação):** salto de RMS ≥ `ONSET_JUMP_RATIO = 2,5`
  (≈ +8 dB) marca `onsetAt`, descarta `pitchSamples`/`lastAcceptedCents` e só volta a
  alimentar a mediana após `SUSTAIN_SETTLE_MS = 180 ms`. `prevRms` é zerado durante o
  `ignoreUntil` para o fim do tom não virar "ataque".
- **3. Guarda de oitava + alvo pegajoso + tarraxa contínua:** rejeita leitura a ±60 cents de
  `f/2` ou `2f` da última frequência aceita quando a clareza não é ≥ +0,06 melhor, com
  escape por tempo (`OCTAVE_GUARD_MS = 450`); histerese de corda adaptativa
  (`LOCK_HYSTERESIS_CENTS = 60` com lock ativo); `TARGET_STABLE_MS 250 → 300` (corda) e
  `TARGET_STABLE_FREE_MS = 250` (nota livre/cromática); **confirmação de salto por
  direção** — até `SPIKE_CENTS = 45` segue na hora, até `SPIKE_MAX_CENTS = 250` é aceito se
  ficar do mesmo lado de `lastAccepted` por `SPIKE_DIRECTION_MS = 220` (não exige ficar
  parada: apertar tarraxa de forma contínua não trava mais o ponteiro), acima de 250 é
  artefato (350 ms estável ou 700 ms monotônico); na troca de alvo com continuidade de
  altura (< 100 cents) as amostras são **mantidas** e `smoothCents` é semeado nos cents
  reais do novo alvo (antes o ponteiro zerava e abria ~400 ms de buraco a cada corda
  cruzada).
- **4. Acabamento:** chip visível `#stateChip` ("sem som · segurando leitura" /
  "fora das cordas soltas · nota real") + `liveStatus` do hold; aviso de processamento do SO
  movido para a linha fixa `#micNotice` (não é mais sobrescrito pelo status); peso da
  mediana = clareza normalizada pelo limiar **ao quadrado**; com lock ativo, quadro com
  clareza < `clarityMin + 0,05` não move o ponteiro; `aria-valuenow` limitado a 2×/s
  (`ARIA_THROTTLE_MS = 500`); em hold > `HOLD_SLOW_MS = 1500` a cadência cai para
  `IDLE_INTERVAL_MS = 80` e volta a 40 ms no primeiro quadro com som.
- **5. Leitura livre no modo padrão + 3ª camada de decimação:** `resolveTarget` devolve alvo
  cromático (`nota real`, `stringIndex: -1`, corda mais próxima em `.is-near`) quando a nota
  fica a mais de `STANDARD_FREE_ENTER_CENTS = 150` da corda solta mais próxima, voltando
  abaixo de `STANDARD_FREE_EXIT_CENTS = 100` (o plano previa 200/150 — **não disparava**:
  no vão de 500 cents entre cordas, o máximo de uma nota temperada é 200 cents);
  `MAX_FREQ 1100 → 1600` Hz (cobre E6 = 1318 Hz) e **`BEEP_FREQ 1320 → 1760` Hz** para o
  bipe ficar fora da faixa analisada; decimação em três camadas — 4 (< 250 Hz), 2
  (250–800 Hz) e 1 (≥ 800 Hz, busca a partir de 700 Hz, ~157 mil mult/quadro) — com
  alocação única dos buffers no tamanho máximo. **Bug pego pelo teste:** as camadas 2 e 1
  buscam lags curtos, onde o NSDF de corda grave ainda é alto (~0,9) e devolvia uma nota
  aguda fantasma ("G6"); leitura de camada alta que foge > 300 cents da última aceita é
  conferida na camada completa (fator 4) e, divergindo > 50 cents, vale a completa.
- **Badge:** `V.6` no `demo/afinador/index.html`.
- **Validação:** `node --check` OK; teste de integração **51/51 PASS** com o `script.js` real
  em sandbox `vm` (DOM/WebAudio/timer simulados, fora do repo): cadeia `source → highpass →
  analyser`, `#micNotice` fixo com supressão de ruído, E2 em 0 cent + deadband com +1 cent
  travado em 0 e +3 cents saindo, hold com chip e cadência 40 → 80 ms (e volta a 40 ms com
  som), textos limpos só em 5 s preservando a corda, salto de +85 cents rejeitado em 160 ms
  e aceito em ~220 ms, tom de referência ignorado ~1,55 s, E5/E6 em leitura livre (ponteiro
  no centro, sem travar em +50), subida F2 → G2 (livre) → A2 (corda) com desvio ~0, ataque
  de +8 dB não trocando o alvo, guarda de oitava bloqueando `2f` em 200 ms e aceitando após
  450 ms, `aria-valuenow` a 1,9/s, A4 cromático em 0 cent, "Parar" cancelando o timer e
  desconectando o filtro. `seo_checker.py` / `geo_checker.py` / `validar_ontologia.py`:
  resultado **idêntico ao baseline** (demo privado `noindex`, ontologia 100/100).
- **Pendente:** testar no celular real (Chrome Android e Safari iOS) — corda nova sendo
  apertada, harmônico de 12ª casa e o chip de hold.

### 2026-12-29 — `/demo/afinador/` V.5: afinador firme no celular (tempo em ms, hold, mic cru, EMA dupla)
- **Diagnóstico (somente leitura) das causas da oscilação no celular:** portas contadas em
  "quadros" (o rAF entregava 41–50 ms reais em vez dos 35 ms previstos, então cada aparelho
  tinha um afinador diferente); hold de 1,5 s que **apagava** alvo/corda/histórico entre duas
  palhetadas; gate absoluto 0,006 inalcançável em microfone de celular com ganho baixo;
  `getUserMedia` sem escolher microfone e sem checar o processamento que o SO mantém ligado;
  o próprio tom de referência entrando pelo alto-falante; dupla suavização (EMA 0,30 + slew
  6 cents + `transition` CSS de 150 ms); e, nas cordas agudas, 1 lag = 47–63 cents contra
  tolerância de 3 cents, com viés de +1,1 cent em A4.
- **A. Tempo em ms e cadência fixa:** `ANALYSIS_INTERVAL_MS = 40` agora em `setTimeout`
  (fora do rAF, `stopLoop()` no lugar de `cancelAnimationFrame`); `TARGET_STABLE_MS = 250`,
  `SPIKE_CONFIRM_MS = 350`, `MEDIAN_WINDOW_MS = 250` (mín. 3 leituras), `ACQUIRE_MS = 150`.
- **B. Hold não destrutivo + gate adaptativo:** `SILENCE_KEEP_MS = 1500 → 5000`;
  `clearReading()` preserva `targetKey`, corda ativa e histerese (só os textos vão para "--")
  e o selo "Afinada!" cai junto com o esmaecer; `HOLD_DIM_MS = 400` liga `.is-holding`
  (ponteiro em `opacity: .45`). Gate deixa de ser fixo: piso `NOISE_GATE_RMS = 0.003` +
  referência de envelope com meia-vida de 700 ms (`NOISE_GATE_REL = 0.06`, −24 dB).
  **Bug pego pelo teste de integração:** a primeira versão do gate (mínimo móvel de RMS em
  2 s) bloqueava a si mesma (gate = 3× o próprio quadro) e deixava o afinador surdo no
  primeiro som; foi trocada pelo envelope.
- **C. Microfone cru:** `pickMicrophone()` via `enumerateDevices()` prefere microfone sem
  rótulo de processamento de voz; `audioConstraints()` com `advanced[]` + `sampleRate: 48000`
  e fallback para `{audio:true}` em `OverconstrainedError/NotSupportedError/TypeError`;
  `processingNotice()` lê `track.getSettings()` e avisa no status quando o SO mantém
  eco/supressão/AGC; `BiquadFilterNode` highpass em 70 Hz (`HPF_FREQ`) entre `source` e
  `analyser`; `AudioContext({latencyHint:'interactive'})`; `playTone()` marca `ignoreUntil`
  (duração do tom + 150 ms) e a análise ignora a janela — o celular não ouve o próprio
  alto-falante.
- **D. Uma suavização só + precisão nas agudas:** `EMA_ALPHA 0.30 → 0.20` com
  `EMA_ALPHA_STABLE = 0.12` dentro de `STABLE_ZONE_CENTS = 6`, os dois normalizados por `dt`
  (`emaFactor`); slew por tempo (`MAX_SLEW_CENTS_PER_SEC = 120`); `smoothCents = 0` na troca
  de alvo (não herda os cents da corda anterior); transição CSS do ponteiro
  `150 ms ease-out → 35 ms linear`; decimação adaptativa — fator 4 abaixo de
  `DECIMATION_CUTOFF_FREQ = 250 Hz` e fator 2 acima (busca a partir de
  `HIGH_SEARCH_MIN_FREQ = 180 Hz`, custo ~216 mil mult/quadro contra ~168 mil), eliminando a
  quantização de 47–63 cents/lag e o viés de +1,1 cent em A4; a mediana passa a ser ponderada
  pela clareza (`weightedMedian`).
- **Badge:** `V.5` no `demo/afinador/index.html` (comentário de subir versão atualizado).
- **Validação:** `node --check` OK; teste de integração **25/25 PASS** com o `script.js` real
  em sandbox `vm` (DOM/WebAudio/timer simulados, fora do repo): cadeia
  `source → highpass → analyser`, E2 em 0 cent com selo "Afinada!", hold + esmaecer em
  400 ms e textos limpos só em 5 s preservando a corda ativa, retomada em E2 sem trocar de
  corda, pico de +85 cents por 200 ms sem mover o ponteiro (aceito após 350 ms), tom de
  referência ignorado por ~1,55 s, A4 cromático com 0 cent (viés da V.4 era +1,1), "Parar"
  cancelando o timer e desconectando o filtro. `scripts/seo_checker.py`,
  `scripts/geo_checker.py` e `scripts/validar_ontologia.py`: resultado **idêntico ao de antes
  da mudança** — o `/demo/afinador/` é demo privado `noindex` e, por decisão do projeto, não
  tem meta description/OG/canonical/JSON-LD (ontologia 100/100; as falhas dos outros dois
  checkers são pré-existentes em todo o repositório e não foram tocadas).
- **Deploy (29/12/2026):** `npx wrangler deploy` → worker `sosseo-site`, 3 assets novos
  (`/demo/afinador/index.html`, `style.css`, `script.js`) em 8233 arquivos lidos;
  Version ID `aec3bc3d-d2b6-4f18-9bf1-0fe80082db24`. Conferido em produção:
  `https://sosseo.com.br/demo/afinador/` com badge `V.5` e os três arquivos com SHA-256
  idêntico ao local (`Cache-Control: public, max-age=0, must-revalidate`, então o visitante
  revalida o CSS/JS antigo na primeira visita).
- **Pendente:** testar no celular real (Chrome Android e Safari iOS). Se o Safari mantiver o
  Processamento de Voz, o próprio status do afinador avisa.

### 2026-12-26 — `/demo/afinador/` V.4: rastreio contínuo da tarraxa + rejeição de picos separada
- **Problema da V.3:** o hold de 220 ms + `ATTACK_JUMP` congelavam o ponteiro e, a cada
  pausa/decay do som (reset em 280 ms), o ponteiro voltava ao centro e recomeçava a subida
  — sensação de "travado" ao girar a tarraxa devagar e re-palhetar.
- **V.4 (`script.js`, bloco "V.4" no topo):** `MEDIAN_WINDOW = 7`; `ACQUIRE_FRAMES = 3`
  (só começa a mover após 3 leituras — ~100 ms de acomodação do ataque, sem congelar);
  pico e variação real separados por **confirmação**: variação ≤ `SPIKE_CENTS = 45` por
  leitura é aceita na hora (tarraxa real gira < ~30 cents/quadro), salto > 45 só vale se
  persistir por `SPIKE_CONFIRM_FRAMES = 7` leituras (até ~9 quadros/315 ms de artefato de
  ataque são ignorados, e o ponteiro segue o último valor aceito — não congela);
  `EMA_ALPHA = 0.30` e `MAX_STEP_CENTS = 6` (~170 cents/s, 7,2°/quadro); ponteiro sempre
  limitado por `clampCents` a ±50 cents / ±60°. **Pausa do som:** `SILENCE_KEEP_MS = 1500`
  mantém a leitura; ao limpar (`clearReading`) os textos vão para "--" mas o ponteiro
  **fica na última posição** — o próximo toque desliza a partir dali (não volta ao centro;
  reset ao centro só em Iniciar/Parar/trocar modo). Transição CSS do ponteiro: `150ms ease-out`.
- **Badge:** `V.4` no `index.html` (comentário de subir versão atualizado).
- **Validação:** `node --check` OK; detector 28/28 PASS; teste de integração V.4 (script
  real em sandbox `vm`, fora do repo) 19/19 PASS — 1º movimento em +160 ms, passo máx.
  7,2°/quadro, fim de curso exato em |50 cents|/|60°|, tarraxa −40→0 cents com 32 posições
  intermediárias e "Afinada!" +600 ms após chegar em 0, pico de +85 cents por 6 quadros sem
  mover o ponteiro (0,0°), 1 quadro de alvo errado ignorado, +260 cents exibido como
  −50 cents/−60° (alvo D3), pausa de 1,8 s mantém o ponteiro em −24° e o toque seguinte
  desliza de −20→−8 cents (passo máx. 4,4°).

### 2026-12-26 — `/demo/afinador/` V.3: ponteiro mais calmo + badge de versão
- **Badge de versão:** `<p class="versao-badge">V.3</p>` logo abaixo do `<h1>` no
  `demo/afinador/index.html` (com comentário HTML lembrando de subir a cada versão:
  V.3 → V.4 → …) e estilo discreto `.versao-badge` no `style.css`.
- **Movimento do ponteiro (`script.js`, bloco "V.3" no topo das constantes):**
  `MEDIAN_WINDOW = 9`, `EMA_ALPHA_TRACK = 0.24` (fora da zona estável) /
  `EMA_ALPHA_STABLE = 0.12` (com `|cents| <= STABLE_ZONE_CENTS = 4`), slew rate
  `MAX_STEP_CENTS = 4` (~112 cents/s), acomodação de ataque `ATTACK_HOLD_MS = 220`
  (ponteiro fica parado durante o ataque/troca de alvo e só depois desliza a partir
  da posição atual — nunca salta para a leitura bruta) e detector de salto
  `ATTACK_JUMP_CENTS = 70` comparando **leituras consecutivas** (`state.lastRawCents`),
  não o ponteiro — corda legitimamente muito desafinada segue até o fim de curso sem
  re-disparar o hold. Leitura exibida em cents/Hz e ângulo passam por `clampCents()`
  (±`VU_LIMIT_CENTS` = ±50 cents → ±60°), nada passa dos extremos da escala.
  Transição CSS do `.vu-needle`: `240ms cubic-bezier(0.22, 0.61, 0.36, 1)`.
- **Validação:** `node --check` OK; detector de pitch 28/28 PASS (mesmo teste da V.2);
  teste de integração V.3 (script real em sandbox `vm` com DOM/WebAudio simulados e
  frames de rAF, arquivo fora do repo) 14/14 PASS — ataque segurado ~220 ms (1º
  movimento em +320 ms), passo máximo do ponteiro 4,8°/quadro, ponteiro nunca além de
  ±60°, cents exibido limitado a ±50, tarraxa -40→0 cents acompanhada com 29 posições
  intermediárias e trava "Afinada!" ~880 ms após chegar em 0, salto de +85 cents por
  6 quadros sem mover o ponteiro, 1 quadro de alvo errado ignorado, leitura +260 cents
  exibida como +50 cents / +60°.

### 2026-12-26 — Demo privado `/demo/afinador/` (afinador de violão e guitarra)
- **Novos arquivos (únicos tocados):** `demo/afinador/index.html`, `demo/afinador/style.css`,
  `demo/afinador/script.js`. HTML/CSS/JS puro, zero dependências externas (fonte do
  sistema, sem Google Fonts, sem GA4/Pixel). Tema escuro no padrão dos demos de `/demo/`.
- **Privacidade / indexação:** `<meta name="robots" content="noindex, nofollow, noarchive">`;
  a rota já é coberta pelo `_headers` (`/demo/*` → `X-Robots-Tag: noindex, nofollow,
  noarchive, nosnippet`, linha 39 — não alterado). `robots.txt` **não** bloqueia `/demo`
  (crawler lê o noindex). Fora de `sitemap.xml`/`sitemap_index.xml`; nenhum link em
  página pública e nenhuma edição em `demo/index.html`.
- **Funcionalidade:** `getUserMedia` (echoCancellation/noiseSuppression/autoGainControl
  desligados) → `AnalyserNode` (fftSize 2048) → detector NSDF/autocorrelação normalizada
  com pico de McLeod (anti-oitava), interpolação parabólica, noise gate por RMS (0,01),
  clareza mínima 0,72, faixa 65–1100 Hz, mediana de 5 leituras + EMA nos cents.
  Modos padrão E-A-D-G-B-E (6 cordas com histerese + tom de referência por
  `OscillatorNode`) e cromático (A4 = 440 Hz). VU em SVG (arco ±50 cents, zona verde
  ±3 cents, ponteiro com transição 120 ms), leitura em Hz e cents, trava "Afinada!" após
  0,4 s dentro de ±3 cents (classe `.in-tune`, bipe 1320 Hz/70 ms, `navigator.vibrate(60)`),
  toggles de som e vibração. Microfone liberado em "Parar", `visibilitychange` e `pagehide`.
  Erros amigáveis para permissão negada, sem microfone, microfone ocupado e contexto não HTTPS.
- **Ajuste pós-teste (26/12/2026) — cordas graves (5ª A2 e 6ª E2) e ponteiro do VU:**
  causa raiz das graves: com `fftSize = 2048` e `MIN_FREQ = 65` a janela útil do NSDF era
  só ~27 ms (~2,2 ciclos de E2). Mudanças: `FFT_SIZE = 4096` (~85 ms, ~5,5 ciclos de E2),
  `MIN_FREQ = 55`, decimação por média de 4 amostras antes da autocorrelação
  (`DECIMATION = 4`, custo ~4× menor — 824×190 ≈ 157 mil mults por análise), noise gate
  `0.006`, clareza adaptativa por faixa (`CLARITY_MIN = 0.72`; `CLARITY_MIN_LOW = 0.60`
  abaixo de `LOW_FREQ_CUTOFF = 150 Hz`) e histerese `HYSTERESIS_CENTS = 30`.
  Ponteiro: `MEDIAN_WINDOW = 7`, `EMA_ALPHA = 0.18` (era 0,32), slew rate
  `MAX_STEP_CENTS = 8` por análise (~224 cents/s) e *debounce* de troca de alvo
  (`TARGET_STABLE_FRAMES = 2`) para pico transitório não trocar de corda nem resetar o
  filtro; transição CSS do ponteiro `120ms → 200ms ease-out`. Teste numérico do
  `detectPitch` (script fora do repo): 28/28 PASS em 44,1 kHz e 48 kHz — E2/A2/D3/E4/
  A4/C#5/A5 com erro ≤ 0,5 cent, E2 decaindo 0,25→0,04 e E2 fraco com ruído ≤ 2,5 cents,
  harmônicos 2..6 fortes sem erro de oitava, ruído branco e silêncio rejeitados.
- **Validação:** revisão estática integral dos 3 arquivos (sintaxe, hierarquia de H1/H2,
  ids/classes conferidos entre HTML/CSS/JS, `noindex` no HTML e no `_headers`). O terminal
  do ambiente não executou comandos (`node --check` e servidor local não rodaram) —
  **pendente**: rodar `node --check demo/afinador/script.js`, testar em
  `http://localhost:8000/demo/afinador/` (microfone só em HTTPS/localhost) e publicar com
  `npx wrangler deploy` → `https://sosseo.com.br/demo/afinador/`.

### 2026-12-04 — WhatsApp do lead no `painel-leads` + extensão privada do Chrome (MV3)
- **Extensão (fora do deploy):** `c:\Users\Reinaldo\Desktop\A Sites\extensao-whatsapp-leads`.
  `manifest.json` MV3 com permissões `tabs` + `scripting` e hosts
  `*://*.sosseo.com.br/*` e `https://web.whatsapp.com/*`; `content-panel.js`
  (content script do painel: escuta `abrir-whatsapp-extensao` na `window`, repassa
  `{ phone, text }` por `chrome.runtime.sendMessage` e responde em
  `whatsapp-extensao-resposta` com JSON string, que atravessa a fronteira do
  mundo isolado sem perda); `background.js` (procura a aba já aberta de
  `web.whatsapp.com`, abre uma só se não existir, foca com `chrome.tabs.update` +
  `chrome.windows.update` e injeta uma âncora temporária
  `/send?phone=55…&text=…`, executa `.click()` e remove o elemento — roteador SPA
  do WhatsApp, sem reload e sem salvar contato; reforço por `pushState`/`popstate`
  e, em último caso, navegação da própria aba).
- **`painel-leads/app.js` (nova seção 12):** botão **💬 WhatsApp** no card do
  Kanban (com `stopPropagation`, sem abrir o modal de edição) e coluna **WhatsApp**
  na tabela de leads por site (delegação de evento, botão por lead com telefone
  válido). Ao clicar no desktop: dispara `abrir-whatsapp-extensao` com o telefone
  normalizado (DDD + número recebe `55`) e a mensagem de triagem; sem a extensão
  instalada cai em `https://web.whatsapp.com/send?phone=…&text=…`; celular/tablet
  vai para `api.whatsapp.com`; se a extensão não confirmar em 2,5 s, o painel cai
  no link padrão em vez de travar.
- **Detecção de desktop por ponteiro/UA** (`pointer: fine`, `userAgentData`), sem
  depender da largura da janela — uma janela estreita no desktop continua usando a
  extensão em vez de abrir o app.
- **Cache-busting:** `painel-leads/style.css?v=3` e `painel-leads/app.js?v=4`.
- **Deploy:** commit `cfb0a9f` → `npx --yes wrangler deploy`, worker `sosseo-site`,
  **Version ID `42d7adff-0d8d-44f7-ae67-de4e1f4a22a6`** (04/12/2026), 8021 arquivos de
  assets. Verificação em produção: `/painel-leads/` (200) já serve
  `style.css?v=3` + `app.js?v=4`; `app.js` publicado com `abrir-whatsapp-extensao`,
  `estaNoDesktop`, `card-wa-btn` e `site-lead-wa-btn`; `style.css` com as classes
  novas. Um primeiro deploy subiu por engano o log local `deploy-wrangler.log` como
  asset — o arquivo foi removido e o deploy seguinte (mesmo Version ID acima) o
  retirou do ar (`/deploy-wrangler.log` → **404**). Lição: logar deploy fora da raiz
  do site.
- **Validação:** `seo_checker` 141 achados legados (mesmo baseline de 01/12),
  `geo_checker` 93% (baseline, `passed: true`), `validar_ontologia.py --strict`
  **75 páginas, 0 erros, 0 avisos, 100/100**. Testes locais: `node --check` nos
  3 JS, 12 verificações de normalização/URL, 19 verificações do `app.js` real em
  DOM simulado e 14 verificações em Chrome real (card, clique, evento, fallback e
  tabela) — todas passando.

### 2026-12-01 — Deploy em produção do commit `1406f7b` (Cloudflare)
- **Publicação:** `npx wrangler deploy` → worker `sosseo-site` (assets na raiz `.`),
  **Version ID `ad806f7c-02e5-468a-be2b-8b33d6753ba7`**, data **01/12/2026**.
  Conta confirmada com `wrangler whoami`: `Sosseosites@gmail.com's Account`
  (`aa2e4e4aa686374dc1555974a56df0f6`), autenticação OAuth.
  8008 arquivos lidos do diretório de assets; `No updated asset files to upload`
  (0,36 KiB enviado — assets já sincronizados), upload em 24,05 s.
- **Commit publicado:** `1406f7b` — *ontologia JSON-LD corrigida nas páginas de
  conteúdo + blocos GEO* (64 arquivos alterados).
- **Verificação pós-deploy (produção, HTTP 200):** `/contato/`,
  `/meu-site-nao-aparece-no-google/`, `/anuncios-sem-segmentacao/`,
  `/case-baden-rodas-e-pneus-seo-tecnico-e-geo-em-campinas/` e
  `/category/marketing-industrial-b2b/` já trazem `#unidade-campinas`,
  `hasOfferCatalog` e `FAQPage`/`BreadcrumbList` com o `@id` **da própria página**
  (0 referências ao `@id` do post mestre). `llms.txt` com 16 KB e
  `post-sitemap.xml` com 48 `<loc>`.
- **Domínio × workers.dev:** o HTML de `sosseo.com.br` é idêntico ao de
  `sosseo-site.sosseosites.workers.dev` até o fim do arquivo; a diferença de bytes
  (~367) é apenas o beacon automático do Cloudflare Web Analytics
  (`static.cloudflareinsights.com/beacon.min.js`) injetado no domínio — não é
  divergência de conteúdo.
- **Validação:** `py scripts/validar_ontologia.py --strict` → 75 páginas,
  **0 erros, 0 avisos, 100/100**.
- **Achado de infra:** a variável de ambiente `CLOUDFLARE_API_TOKEN` da máquina está
  **inválida** (`/accounts` → erro 9109) e sobrepõe o login OAuth; `wrangler` só
  funcionou com `Remove-Item Env:CLOUDFLARE_API_TOKEN` na própria sessão. A variável
  precisa ser removida/rotacionada (ver pendências) — nenhum token foi gravado em arquivo.

### 2026-12-01 — Ontologia/grafo semântico + blocos GEO nos artigos (sem tocar Home e LPs)
- **Diagnóstico:** o grafo do site declarava `https://sosseo.com.br/#organization` **vazio**
  (só `department`/`location`) em 69 páginas, mantinha **duas entidades** para a marca
  (`#Organization` Corporation e `#organization` Organization), e o `#localbusiness`
  (Osasco) era citado como se fosse a marca inteira. **9 artigos publicados** carregavam
  `FAQPage` e `BreadcrumbList` com o `@id` do post mestre
  `como-vender-usinagem-sem-guerra-de-precos` — ou seja, declaravam-se como outro artigo.
- **Correções aplicadas** (`scripts/enriquecer_schema.py`, ferramenta local):
  `@id` de FAQPage/breadcrumb reescrito para a URL da própria página; FAQPage reconstruído a
  partir do **FAQ visível** (Yoast ou `h3`+`p`); `#organization` completo (nome, `sameAs`,
  `taxID`, `areaServed`, `knowsAbout`, `subOrganization`, `hasOfferCatalog`) e sem NAP;
  novo nó `#unidade-campinas` (`Organization` + `branchOf`); `#website` declarado onde faltava;
  nós `WebPage`/`Article`/`ImageObject`/`Person` com `about`, `mentions`, `mainEntityOfPage`,
  `breadcrumb` e datas; catálogo simétrico de **5 `Service`** com `areaServed`
  (Osasco, São Paulo, Grande SP, Campinas, RMC, Interior).
- **Escopo:** 62 arquivos — 48 posts, `sobre`, `contato`, `politica-de-privacidade`,
  7 arquivos de categoria e 2 de autor. **Home, `lp-criacao-de-sites`, `lp-anuncios-google`,
  `posicionamento-industrial-b2b` e as duas `transforme-sua-oficina-*` ficaram intactos**
  (conferido com `git diff --name-only`).
- **Conteúdo (GEO + links internos):** bloco de resposta direta com H2 próprio, lista de
  três pontos e links descritivos inserido em 18 páginas prioritárias (8 rotas locais,
  case Baden, psicanálise, 6 artigos do Google Perfil, `meu-site-nao-aparece-no-google`,
  `quanto-custa-um-site-profissional-que-vende` e `homologacao-de-fornecedores-industriais`),
  sempre antes do H2 de conclusão / FAQ. Data de modificação visível atualizada para 01/12/2026.
- **`llms.txt`:** 6 artigos que estavam fora do índice (Câmbio e Mecânica de Campinas/Osasco,
  Psicanálise, Sucessão Familiar) entraram; lista renumerada para 48 itens.
- **Validação:** `py scripts/validar_ontologia.py --strict` → **100/100, 0 erros, 0 avisos**
  (8 páginas congeladas listadas como exceção); `geo_checker` **93%** (era 92%);
  `seo_checker` **141 achados legados** (mesmo baseline, sem regressão).

### 2026-11-30 — Registro v3: painelUrl nos Câmbios, tokenEnv e unidade da Baden no CRM Geral
- **`js/sites-sosseo.js`:** `cambio-campinas` e `cambio-osasco` passaram a ter
  `painelUrl: .../painel-leads.html` (antes vazio) — o botão **"CRM do site ↗"**
  do módulo 🌐 Sites agora aparece nos quatro Câmbios e na Baden, no mesmo padrão.
- **Novo campo `tokenEnv`** no registro: `PAINEL_TOKEN` nos Câmbios (Bearer) e
  **`CRM_TOKEN` na Baden** (`?token=`). Nenhum valor de token entra no arquivo —
  o campo só nomeia o secret do projeto Cloudflare de cada site.
- **`painel-geral/app.js`:** `tokenEnvDe(site)` alimenta todos os textos de ajuda
  do 🔑 (card de "credencial não configurada", card de token recusado, prompt do
  botão e `title` do cadeado) — fim da instrução genérica que mandava procurar
  `PAINEL_TOKEN` na Baden.
- **`painel-geral/app.js` — unidade da Baden:** `leadVehicle()` e `leadRegion()`
  caem em `unidadeNome`/`unidade` quando não há empresa/bairro, então o card e a
  coluna mostram "Baden Powell (Jd. Nova Europa)" ou "Baden Pneus Centro
  Automotivo - Loja 2". No modal, quando a unidade é o único dado de local, ela
  não é repetida em "Veículo / Empresa" **e** "Bairro / Região".
- **`painel-leads/app.js`:** `siteTokenEnv(site)` mostra o secret correto no
  `site-meta` de cada cartão, no placeholder do campo de token e nas mensagens de
  status/erro. Login e fluxo de Campinas/Osasco intactos.
- **Cache-busting:** `painel-geral` → `app.js?v=14` e `sites-sosseo.js?v=3`;
  `painel-leads` → `app.js?v=3` e `sites-sosseo.js?v=3`.
- **Validação:** `node --check` nos 3 JS (OK); diff conferido arquivo a arquivo.
- **Deploy:** `npx wrangler deploy` publica esta versão junto com os commits de
  30/11 que estavam pendentes (painel-geral v13 com registro central, `auth`
  corrigido de Mecânica/Portal Molde/Psicanálise e `no-store` do registro em
  `_headers`).

### 2026-11-30 — CRM Geral v13: blindagem do token (colagem, sanitização e diagnóstico)
- **Prompt do 🔑 agora abre VAZIO** (antes vinha pré-preenchido com o valor salvo, o que
  concatenava valor antigo + novo quando se colava por cima). Texto explica: campo
  vazio + OK remove o token; Cancelar mantém.
- **`sanitizaToken()`** remove prefixo `Bearer ` (case-insensitive), aspas simples/duplas
  nas pontas, quebras de linha/tabulações e espaços externos — aplicado **na gravação**
  (🔑) e **no envio** (`fetchSource`). Valor com espaço no meio é recusado com aviso
  ("Token em formato inválido") em vez de gerar um 401 sem explicação.
- **Diagnóstico no card de erro:** o corpo do 401/403 do backend passa a ser lido
  (`Sessão inválida ou expirada.`, `não autorizado`, 403 de perfil) e exibido no card;
  `expiracaoDoToken()` decodifica o payload base64url e mostra **quando o token salvo
  expira/expirou** (`exp`/`e`), sem expor a assinatura.
- **Tokens permanentes habilitados** nos Workers de Câmbio Campinas (código +
  `PAINEL_TOKEN`) e Osasco (secret `PAINEL_TOKEN`) — ver PROGRESS dos projetos.
- Cache-busting `style.css?v=13` e `app.js?v=13`.


### 2026-11-30 — Painel Geral v12: leads nas colunas do site, origem segura e cache do registro
- **Colunas por site agora exibem os leads ATIVOS daquela fonte** (`allLeads`) além dos
  arquivados, separados por "Novos · N" e "Arquivados · N". O lead novo recebe selo
  discreto **Novo**, borda âmbar e o modal abre com "Arquivar →" (ao arquivar, o card
  migra na hora para o grupo de arquivados).
- **`siteOf()` seguro:** prioriza `siteName`, ignora `source` quando é canal
  (`WhatsApp`, `Site`, `Google`…), resolve por **domínio**
  (`mecanicaosasco.com.br`, `portalmoldeinjecao.com.br`, `sosseo-crm`…) e **nunca**
  cai em `SITES[0]`: sem correspondência o lead vai para a coluna explícita
  **"Origem ?"** (`__desconhecido`). Fim do empilhamento em Câmbio Campinas, que
  acontecia com FG Car, Portal Molde e SOSSEO (payloads sem `siteName`).
- **Migração não reescreve mais `_siteKey` desconhecida:** a chave original é
  preservada e só a renderização decide a coluna (antes a migração gravava
  `SITES[0]` e a troca era persistida no próximo save).
- **Guarda de carregamento:** `loadState()` agora tem `try/catch` (estado corrompido
  ou registro ausente não derruba mais o script) e `init()` mostra banner quando
  `/js/sites-sosseo.js` não carrega, em vez de ficar mudo em "0".
- **`_headers`:** `/js/consentimento-cookies-sosseo.js` continua com 7 dias de cache e
  `/js/sites-sosseo.js` passou a `no-store, no-cache, must-revalidate` (regras por
  arquivo, para o header não sair concatenado) — atualização de `auth` e URLs do
  registro vale no próximo carregamento.
- **Campos:** `empresa` (usado pelo Portal Molde) aceito em `leadName` e
  `leadVehicle`; cartões das colunas passaram a exibir veículo/empresa.
- Cache-busting: `style.css?v=12` e `app.js?v=12`.
- Validação: `node --check` no `app.js`; `seo_checker` 141 achados legados (baseline),
  `geo_checker` 92% aprovado, `validar-ga4-sosseo.mjs` 0 erros; testes headless em
  produção (colunas com "Novos", arquivamento pela coluna, coluna "Origem ?" e
  registro bloqueado sem crash).


### 2026-11-30 — Painel Geral: fonte única de sites + avisos de credencial x token recusado
- **Fim da cópia divergente:** `painel-geral/app.js` não mantém mais um array `SITES`
  próprio — passou a consumir `window.SOSSEO_SITES` (`js/sites-sosseo.js`, carregado
  antes do `app.js` no `index.html`) e só normaliza os nomes (`leadsApi→url`,
  `abrev→abv`). Era essa duplicação que deixou **Câmbio Campinas** (auth em 17/11) e
  **Câmbio Osasco** (auth em 25/11) recebendo HTTP 401: o painel chamava os endpoints
  sem credencial e sem botão 🔑.
- **`siteOf()` sem índices posicionais:** resolve por `key` e, no fallback, por mapa
  texto→`key` (obrigatório agora que a ordem das colunas vem do registro central).
- **`fetchSource()` resiliente:** não pula a fonte quando falta token; tenta a leitura
  e, em 401/403 sem credencial, registra `credencial ausente`. Isso protege contra
  divergência nos **dois** sentidos (site protegido marcado como público e vice-versa).
- **Mensagens distintas na coluna:** `erroLegivel()` agora devolve
  `{ tipo, titulo, texto }` e `buildSiteColumn()` aplica
  `site-error--sem-credencial` (âmbar = configurar o 🔑),
  `site-error--recusado` (vermelho = token expirado/recusado, HTTP 401/403),
  `site-error--rede` (azul), `site-error--servidor` / `--http` (laranja).
  Acabou o aviso genérico que mandava clicar num cadeado inexistente.
- **Registro central corrigido:** `auth` ajustado à realidade medida em 30/11 —
  `mecanica-campinas`, `mecanica-osasco`, `portal-molde` e `psicanalise` respondem
  **200 sem token** (eram `bearer`); os quatro protegidos seguem
  `cambio-campinas`, `cambio-osasco`, `cambio-piracicaba` (`bearer`) e `baden` (`token`).
  `?v=2` do registro aplicado nos dois painéis.
- **Cache-busting:** `painel-geral/index.html` com `style.css?v=11` e `app.js?v=11`.
- **Validação:** `node --check` nos dois JS; `seo_checker` 141 achados legados
  (baseline, sem regressão), `geo_checker` 92% aprovado, `validar-ga4-sosseo.mjs`
  0 erros; teste headless em produção (11 colunas, 🔑 em Campinas/Osasco e avisos
  distintos por tipo de falha).


### 2026-11-30 — CRM Geral: Baden e Câmbio Piracicaba passam a entregar leads + erros visíveis
- **Causa raiz encontrada:** os dois endpoints respondiam **sem**
  `Access-Control-Allow-Origin`. O painel roda em `sosseo.com.br` e o navegador
  descartava a resposta (`Failed to fetch`), então as colunas "Baden Pneus" e
  "Câmbio Pirac" ficavam sem leads mesmo com token configurado. Os outros 8 sites
  já respondiam com `Access-Control-Allow-Origin: *`.
- **Correção nos backends dos clientes** (commits nos repositórios
  `badenrodasepneus` e `cambioautomaticopiracicaba`): allowlist de origens
  (`sosseo.com.br`, `www`, o próprio domínio), `Vary: Origin`,
  `Access-Control-Allow-Methods: GET, POST, OPTIONS` e
  `Access-Control-Allow-Headers` (`Content-Type, x-crm-token` na Baden;
  `Content-Type, Authorization` no Piracicaba), aplicados a todas as respostas e
  ao preflight `OPTIONS`. O `POST` público de cada site seguiu intacto.
- **`painel-geral/app.js`:** novo `erroLegivel()` traduz a falha por fonte
  (`token não configurado`, `timeout`, bloqueio de rede/CORS, `HTTP 401/403/5xx`)
  e `buildSiteColumn()` renderiza o aviso `.site-error` dentro da coluna, em vez
  de mostrar "Sem leads" silenciosamente; a barra de status passou a informar
  quantas fontes falharam.
- **`painel-geral/style.css`:** bloco `.site-error` (card vermelho discreto);
  `index.html` com `style.css?v=10` e `app.js?v=10` (cache-busting).
- **Validação:** `node --check` no `app.js`; pré-commit `--strict` dos dois
  clientes em 100/100 (0 avisos); teste headless em `https://sosseo.com.br`
  confirmando `Failed to fetch` → agora resolvido após o deploy dos clientes.


### 2026-11-20 — Painel de leads: Baden Rodas e Câmbio Piracicaba integrados
- Criado `js/sites-sosseo.js` (`window.SOSSEO_SITES`) como **registro central** dos
  10 sites monitorados, já com `badenrodasepneus.com.br` (auth `?token=`) e
  `cambioautomaticopiracicaba.com.br` (auth `Bearer`), além de nome, segmento,
  `siteUrl`, `painelUrl`, endpoint de leads e esquema de autenticação.
- `/painel-leads/`: novo botão **🌐 Sites** com modal "Sites monitorados" —
  status por site (online/token/sem resposta), link direto para o site e para o
  CRM próprio de cada um, campo de token salvo **só no localStorage** e consulta
  **somente leitura** dos leads por site, com tabela e **CSV por site**.
- `/painel-geral/`: `SITES` recebeu `baden` e `cambio-piracicaba` (append, sem
  deslocar os índices antigos); `siteOf()` mapeia os dois por `key`;
  `fetchSource()` passou a enviar `Authorization: Bearer`/`?token=` quando o
  token local existe e a pular a coleta (sem erro) quando não existe; cada
  coluna protegida ganhou o botão 🔑 para configurar o token.
- Segurança: `_headers` agora envia `X-Robots-Tag: noindex, nofollow, noarchive,
  nosnippet` + `Cache-Control: no-store` em `/painel-leads/*` e
  `/painel-geral/*`; `robots.txt` bloqueia `/painel-geral` (já bloqueava
  `/painel-leads`). Nenhum token, senha ou chave foi versionado.
- Cache-busting: `style.css?v=9` e `app.js?v=9` no painel-geral; `style.css?v=2`,
  `app.js?v=2` e `sites-sosseo.js?v=1` no painel-leads.
- Validação: `node --check` nos 3 JS; smoke test headless (Puppeteer + servidor
  local) com **0 erros de página**, 10 cards de site, 8 campos de token, 1 coluna
  em 390 px sem overflow horizontal, filtro por serviço e exportação CSV do
  kanban intactos; `seo_checker` segue com os 141 achados legados e `geo_checker`
  em 92% (sem regressão).
- Observação de segurança (fora deste repositório): o `GET /api/leads` do worker
  `sosseo-crm` responde sem autenticação. O risco é pré-existente e deve ser
  tratado no worker (exigir sessão/token), sem alterar o painel.



### 2026-11-19 — Novo post: câmbio automático em Piracicaba + menu "Novos Sites SOSSEO" corrigido
- Publicado `criacao-de-site-e-seo-para-cambio-automatico-em-piracicaba/`
  (categoria `novos-sites-sosseo`), sobre o polo industrial e logístico de Piracicaba/RMP
  e o posicionamento do centro técnico de transmissões no Google, Maps e IAs.
- Conteúdo: H1 único, 10 H2, tabela comparativa de sintomas por arquitetura (convencional,
  CVT, DSG/Powershift, automatizado), matriz de captação, 5 FAQs em `h3`+`p`, card
  `⚡ Conclusão Estratégica` e bloco de silo com links para Campinas, Osasco e Baden.
- Backlinks editoriais **dofollow** (`rel="noopener"`, sem `nofollow`): home
  `https://cambioautomaticopiracicaba.com.br` (âncora "centro técnico de câmbio automático
  em Piracicaba") e guia `/guia/tranco-cambio-automatico-piracicaba` (âncora "guia técnico
  sobre tranco no câmbio automático em Piracicaba") — exatamente 2 links externos no corpo.
- JSON-LD reescrito: `Article` (`author` = Person Reinaldo, `publisher` = `#organization`),
  `WebPage`+`FAQPage`, `ImageObject`, `BreadcrumbList`, `WebSite`, `Person` e
  `Organization`/`LocalBusiness` com `name`/`logo`/`sameAs` (sem NAP na entidade mãe).
- Menu: a categoria `novos-sites-sosseo` listava o case Baden, mas o dropdown do menu
  "Novos Sites SOSSEO" tinha apenas 7 cases. Inseridos `Câmbio Automático Piracicaba`
  e `Baden Rodas e Pneus (Campinas)` nas 125 submenus (desktop + mobile) de 63 páginas,
  com prefixo relativo correto em cada nível (`./`, `../`, `../../`).
- Card de Piracicaba adicionado no topo de `/category/novos-sites-sosseo/`
  (post 6812, imagem 1024×1024 com variantes 150/300/480/768 em `uploads/2026/11/`).
- Índices: `post-sitemap.xml` (URL + 2 imagens), `sitemap.xml` (lastmod do post-sitemap),
  `llms.txt` (item 42) e `llms-full.txt` (Case 4 + síntese executiva/takeaway).
- Links recíprocos adicionados nos silos dos posts de câmbio de Campinas e Osasco.
- Validação: SEO sem novos achados no artigo novo (0 issues), GEO 100% na página nova,
  JSON-LD válido nos 2 blocos e 72 links internos relativos resolvidos.



### 2026-11-18 — GA4 `G-ZZMDPL7644` no lugar do GTM + Consent Mode v2
- Instalado o **Google Analytics 4 `G-ZZMDPL7644`** direto no `<head>` das **72 páginas
  públicas** (mais o `template-post-padrao.html`): bootstrap inline (Consent Mode v2,
  `wait_for_update: 500`), filtro de tráfego interno `?interno=sosseo` (localStorage +
  `history.replaceState`) e **1 único loader** `gtag/js` por página.
- Consent default: `analytics_storage` liberado (ou `denied` se já houve recusa);
  `ad_storage`, `ad_user_data` e `ad_personalization` sempre `denied` até o aceite.
  `gtag('js', new Date())` imediatamente antes de
  `gtag('config','G-ZZMDPL7644',{anonymize_ip:true,send_page_view:true,traffic_type})`.
- Limpeza do export WordPress: container **`GTM-MWBLQ22S`** (snippet do head, `noscript`
  do body e loader diferido da home) removido em 72 arquivos; comentários vazios
  `<!-- Google Tag Manager -->` eliminados; comentário `AccelerateWP Debug` removido de
  68 páginas; `<noscript>` duplicado do **PixelYourSite** removido de 68 páginas.
- Conversões migradas de `dataLayer.push({event:'generate_lead'})` para
  `gtag('event','generate_lead',{lead_source,service,profile})` no modal de WhatsApp
  (`lead_source: 'whatsapp_modal'`) e no envio dos formulários (`lead_source: 'site_form'`),
  sem duplicar eventos. Meta Pixel `1189104682466848` mantido (PageView + Lead).
- Novo `/js/consentimento-cookies-sosseo.js` (banner "Aceitar todos" / "Só o essencial",
  `gtag('consent','update')`, `#sosseoRevisarCookies`) referenciado antes do `</body>`
  em todas as páginas públicas; `_headers` ganhou cache de 7 dias para `/js/*`.
- Política de Privacidade: seção de cookies reescrita (GA4, Consent Mode v2, IP
  anonimizado) com botão **"Revisar preferências de cookies"**.
- Validação: `node scripts/validar-ga4-sosseo.mjs` (6 cenários: externo limpo, interno,
  recusa e aceite prévios, remoção do interno) em **0 erros**; SEO segue com os mesmos
  **141 achados legados** e GEO **91%** (baseline comparado com worktree do `HEAD`).
- Produção (Chrome headless com perfil limpo, `scripts/testar-ga4-navegador.mjs`):
  hit `GET /g/collect?v=2&tid=G-ZZMDPL7644&en=page_view` com **status 204**,
  `gcs=G101` e **`tt=external`**; com `?interno=sosseo`, `tt=internal`, o parâmetro é
  removido da URL (`/contato/`) e `sosseo_interno_v1=1` fica no `localStorage`.
  **Atenção:** o GA4 publica o `traffic_type` do `config` no parâmetro nativo `tt`
  do hit (não como `ep.traffic_type`) — não "corrija" isso trocando a config.
- Produção (`scripts/testar-ga4-conversoes.mjs`): banner aparece no 1º acesso,
  "Só o essencial" grava `denied` e aplica `consent update`, o botão
  "Revisar preferências" reabre o banner e "Aceitar todos" grava `granted`;
  submit de formulário gera **1** `generate_lead` (`lead_source: site_form`) e **1**
  hit `en=generate_lead` para o GA4. WhatsApp usa o mesmo caminho
  (`lead_source: whatsapp_modal`) em todas as páginas com modal.

### 2026-11-16 — Blog: estudo de caso do site Baden Rodas e Pneus
- Publicado o artigo/estudo de caso `case-baden-rodas-e-pneus-seo-tecnico-e-geo-em-campinas/`
  (categoria `novos-sites-sosseo`), sobre o novo site oficial da **Baden Rodas e Pneus**
  (`https://badenrodasepneus.com.br/`), rede com duas unidades em Campinas/SP.
- Conteúdo: 46 páginas em HTML estático, grafo JSON-LD `AutoRepair` por loja
  (`branchOf`/`subOrganization`, CNPJ 31.319.526/0001-62, NAP individualizado,
  horários 8h–18h e sábado 8h–13h), GEO (chunks citáveis, query fan-out, `llms.txt`),
  Consent Mode v2 (LGPD) e indexação via IndexNow.
- Link editorial contextual **dofollow** para `https://badenrodasepneus.com.br/`
  no corpo do post (âncora "novo site oficial da Baden Rodas e Pneus em Campinas"),
  sem `nofollow`/`ugc`/`sponsored`; links internos para os clusters de criação de
  sites em Campinas, oficina mecânica, autoridade e diagnóstico de indexação.
- JSON-LD reescrito no post (o `publicar-artigo.mjs` não casava o bloco do template
  mestre `saswp-schema-markup-output`): `Article` + `WebPage`/`FAQPage` + `ImageObject`
  + `BreadcrumbList` (Início → Novos Sites SOSSEO → post) + `WebSite` + `Person`,
  com `about`/`mentions` apontando para a Baden (`AutoRepair` das duas lojas).
  Zero `@id` órfão na página.
- Página de listagem `category/novos-sites-sosseo/` recebeu o card novo (imagem 300×300);
  `post-sitemap.xml` (URL + lastmod 2026-11-16 + imagens), `llms.txt` (item 41, seção 3.6)
  e `llms-full.txt` (Case 3 + URL 41) atualizados. `publicar-artigo.mjs` ganhou o
  mapeamento `novos-sites-sosseo` → "Novos Sites SOSSEO".
- Validadores na página nova: **SEO 0 problemas** (`scripts/seo_checker.py`) e
  **GEO 100%** (`scripts/geo_checker.py`). Auditoria do site inteiro segue com os
  **141 achados legados** (73 páginas antigas), sem regressão: o post novo não aparece
  na lista de afetados. `scripts/` só tem `seo_checker.py` e `geo_checker.py` — não
  existe `validar_ontologia.py` nem `validar_grafo.py` neste repositório.
- Imagens novas em `wp-content/uploads/2026/10/`: fachadas do Jardim do Trevo e do
  Jardim Nova Europa em 1024×1024 `.webp` (+ variante 300×300 para o card).

### 2026-11-02 — Auditores SEO e GEO (`scripts/`)
- Criada a pasta `scripts/` (ferramenta local, fora do deploy) com dois validadores
  adaptados das skills `seo-fundamentals` e `geo-fundamentals`:
  `seo_checker.py` (title/description com alvo 50-60 e 70-160, Open Graph, canonical,
  H1 único, alt de imagens) e `geo_checker.py` (JSON-LD, FAQ, listas, tabelas,
  entidade, estatísticas e respostas diretas em pt-BR).
- `scripts/`, `*.py` e `__pycache__/` estão no `.gitignore` e no `.assetsignore`:
  não versionam nem sobem no deploy da Cloudflare.
- Primeira execução: GEO com média **91%** em 75 páginas; SEO com **73 páginas** e
  **141 achados** (47 titles fora de 50-60, 10 páginas sem meta description,
  13 com Open Graph incompleto, 65 com `alt=""`, 0 imagem realmente sem `alt`).
- Pendências reais: `calculadoras-b2b/calculadora-*` (sem description/OG, sem JSON-LD
  e sem autor), `calculadoraoficinas/`, `politica-de-privacidade/` e as LPs
  `transforme-sua-oficina-*` (sem meta description). Os painéis do CRM aparecem no
  relatório porque são `noindex` de propósito — não otimizar.
- Comando: `py scripts/seo_checker.py .` e `py scripts/geo_checker.py .` (o alias
  `python` do Windows está desativado nesta máquina).

### 2026-11-02 — Skills históricas B2B incorporadas às regras
- `.clinerules` ampliado para 15 seções com base em
  `.agent/rules/metadados_artigos.md` e nas skills `seo-fundamentals`,
  `geo-fundamentals`, `manual_escaneabilidade_copywriting` e
  `linkedin_prospeccao_b2b`.
- Metadados agora documentados como **8 itens obrigatórios**, com a
  `Conclusão Estratégica (Takeaway)` fixada como **8º e último item bloqueante**.
- Novas seções: 11 (SEO técnico on-page + Core Web Vitals), 12 (GEO/AEO — query
  fan-out, chunks citáveis, `llms.txt`), 13 (escaneabilidade: regra 2-3-4, pull
  quote, PAS/AIDA, jargão proibido), 14 (prospecção LinkedIn B2B: ICP, cadência de
  4 passos, objeções) e 15 (mapa das skills e adaptações).
- `template-post-padrao.html` recebeu o **bloco comentado dos 8 metadados**
  (pronto para copiar no arquivo-fonte, sem poluir a página publicada).
- `PROJECT_CONTEXT.md` ganhou a seção 12 "Padrão editorial — SEO, GEO e
  escaneabilidade B2B". Nenhuma página em produção foi alterada.

### 2026-11-02 — Kit de governança, deploy e template
- Criado `.assetsignore` documentado: `wp-content/plugins/**`, `wp-content/themes/**`,
  `wp-includes/**` e `wp-content/uploads/**` explicitamente **fora** da lista de
  exclusão; `node_modules/`, `.wrangler/`, docs e `template-post-padrao.html` agora
  ficam de fora do deploy (o build subia arquivos desnecessários).
- `.gitignore` ampliado (caches `.wrangler/`, logs, temporários, arquivos de SO).
- Criados `.clineignore` (economia de tokens em `uploads/`, `node_modules/`, `.git/`),
  `.clinerules` (diretrizes de estrutura semântica, CTAs/WhatsApp, CSS),
  `PROJECT_CONTEXT.md`, `PROGRESS.md` e `template-post-padrao.html`.

### 2026-11-02 — Restauração do layout e CSS dos banners (commit `303f7a5`)
- `.assetsignore` voltou a liberar todos os CSS/JS de `wp-content/plugins` e
  `wp-includes` (commit anterior `51e8c90` havia removido "resquícios" e isso quebrou
  o site publicado).
- Restauradas no `astra-child/style.css` as regras "SOSSEO — BANNERS DO CONTEÚDO"
  (Banner 1 de 2 colunas, card com overlay azul e widgets da sidebar).
- Commit `329e172` — adicionados assets pendentes do Elementor e atualização do `index`.

### 2026-10-29 — Correção do menu e da memória do projeto
- `a1a5e53` / `a0853df` / `8aaeb87` / `c5a08e6` — série de correções no
  `.assetsignore` para enviar `wp-content/themes/astra/assets/css/minified/*`
  (`main.min.css`, `menu-animation.min.css`): sem eles o menu do desktop quebrava.
- `c9551e8` — leads arquivados passam a entrar no topo da coluna (ordenação por `_ts`).
- `cc6b872` — criado `_MEMORIA_PROJETO.md` (contexto rápido para novas conversas).

### 2026-10-28 — Painel Geral e navegação entre CRMs
- `68fe4d5` — novo `/painel-geral/` (CRM que agrega leads dos 8 sites) com login no
  backend do `sosseo-crm` e chave `crm_geral_sosseo_session`.
- `a7fbce7` — botão "CRM Geral" no painel de leads e link corrigido para
  `/painel-leads/`; botões compactados.

### 2026-10-27 — Correções de SEO social e limpeza
- `51e8c90` — `og:image` convertida para JPG 1200×630 (WhatsApp/Facebook), remoção do
  fallback de login local (`admin`/`123`) e exclusão (equivocada) de plugins/themes/
  wp-includes do deploy — revertida em 02/11.

### 2026-10-26 — Análise técnica e publicação
- `ANALISE_PROJETO.md` registrando infraestrutura, estrutura e riscos.
- `4041962` — publicação do artigo 19 (Sucessão Familiar na Indústria).
- `358aabe` — correção da imagem do card do artigo 19 na categoria.
- `24d98f7` / `0b301ba` — remoção do artigo `como-aumentar-margem-industrial-...`
  e de todas as referências (sitemap, llms-full, categoria).

### 2026-10 — Migração
- Export estático do WordPress, criação do `publicar-artigo.mjs`, sitemaps,
  `robots.txt`, `_headers`, `_redirects`, `llms.txt`, `llms-full.txt`,
  calculadoras (`calculadoraoficinas/`, `calculadoras-b2b/`) e LPs.

---

## 🐛 Bugs corrigidos (não repetir)

| Bug | Causa | Solução |
|---|---|---|
| Menu do desktop quebrado | `.assetsignore` excluía `wp-content/themes/` | devolver o tema Astra ao deploy |
| Banner de 2 colunas empilhado, fundo vermelho, botão sem estilo | CSS do Kadence e `block-library` retornando 404 | liberar `wp-content/plugins/**` e `wp-includes/**` + fallback no `astra-child/style.css` |
| Card "Shortlist" branco com texto branco | `.kb-section-has-overlay` sem o `::before` do degradê | regra isolada do overlay em `astra-child/style.css` |
| Widget da sidebar fora da grade | largura da row Kadence do widget | `width/max-width: 100%` + grid de 1 coluna em `#secondary` |
| Leads duplicados na Entrada | ID instável | `leadId()` + dedup por telefone/nome |
| Arquivar/excluir não atualizava | `closeModal()` zerava `currentLead` | capturar o lead antes de fechar |
| Botão "CRM SOSSEO" com URL errada | apontava para `sosseo-crm.workers.dev` | href para `/painel-leads/` |

---

## ⚠️ Pendências / monitoramento

- [ ] Confirmar na Cloudflare se `_headers` e `_redirects` são aplicados no Worker
      static assets (no Pages são nativos; no Worker podem exigir `_routes`/regras).
- [ ] Revisar `og:image` em `.webp` nas páginas antigas (WhatsApp pode não renderizar).
- [ ] `index.html` da home tem 580 KB — avaliar lazy-load/otimização de imagens e CSS.
- [ ] Verificar se `wp-includes/js/*` ainda é referenciado por alguma página legada
      antes de qualquer limpeza (não remover sem auditar).
- [ ] Confirmar que `/painel-geral/` e `/painel-leads/` não ficam acessíveis sem login.
- [ ] Rotacionar o token da Cloudflare usado nos deploys e guardá-lo fora do repositório.
- [ ] **`CLOUDFLARE_API_TOKEN` inválido no ambiente da máquina** (erro 9109 em
      `wrangler whoami`, 01/12/2026): remover ou rotacionar a variável de usuário — ela
      sobrepõe o login OAuth e faz o `wrangler deploy` falhar de primeira.
- [ ] Remover `vercel.json` do repositório (resquício, já replicado em `_headers`/
      `_redirects`) — decidir e executar em um commit dedicado.
- [ ] Migrar a geração de posts para o `template-post-padrao.html` (hoje o
      `publicar-artigo.mjs` clona `como-vender-usinagem-sem-guerra-de-precos/`).
- [ ] Rodar auditoria de links internos após cada lote de artigos novos.
- [ ] Acompanhar Core Web Vitals no Search Console (home + top 10 artigos).

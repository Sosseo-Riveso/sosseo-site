/* ==========================================================================
   Afinador de Violão e Guitarra — demo privado SOSSEO (/demo/afinador/)
   HTML/CSS/JS puro, sem dependências. O áudio do microfone é processado
   somente no navegador (Web Audio API) e nunca é gravado nem enviado.
   ========================================================================== */
(function () {
  'use strict';

  // ---------- Configuração ----------
  var FFT_SIZE = 4096;            // janela de análise (~85 ms a 48 kHz) — garante vários
                                  // ciclos completos das cordas graves (E2 = 82,41 Hz)
  var DECIMATION = 4;             // decima o sinal antes da autocorrelação (custo ~4x menor)
                                  // e funciona como passa-baixa: melhor para as graves
  var DECIMATION_HIGH = 2;        // acima de DECIMATION_CUTOFF_FREQ usa fator 2: a 12 kHz
                                  // 1 lag vale ~47 cents em E4 e ~63 cents em A4 (contra
                                  // tolerância de 3 cents) e a interpolação parabólica
                                  // tinha viés de +1,1 cent em A4; com fator 2 o viés
                                  // some e a quantização cai 4x
  var DECIMATION_CUTOFF_FREQ = 250;  // Hz — acima disso usa DECIMATION_HIGH
  var HIGH_SEARCH_MIN_FREQ = 180;    // Hz — piso da busca no modo fator 2 (mantém custo)
  var DECIMATION_ULTRA = 1;       // V.6: acima de ULTRA_CUTOFF_FREQ não decima — a 1318 Hz
                                  // (E6, 12ª casa/harmônico) 1 lag vale ~95 cents com fator 2
                                  // e ~47 cents sem decimar; custo ~157 mil mult/quadro
  var ULTRA_CUTOFF_FREQ = 800;    // Hz — acima disso usa DECIMATION_ULTRA
  var ULTRA_SEARCH_MIN_FREQ = 700;   // Hz — piso da busca no modo sem decimação
  var MIN_FREQ = 55;              // Hz — cobre E2 com folga (corda frouxa, drop D, 7 cordas)
  var MAX_FREQ = 1600;            // Hz — V.6: era 1100; cobre até ~G6 (E6 = 1318 Hz, 12ª casa)
  var NOISE_GATE_RMS = 0.003;     // piso absoluto do gate adaptativo (era 0,006 fixo)
  var NOISE_REF_HALF_LIFE_MS = 700;  // meia-vida do envelope de nível (referência do gate)
  var NOISE_GATE_REL = 0.06;      // gate relativo = 6% (-24 dB) do envelope recente
  var CLARITY_MIN = 0.72;         // correlação mínima (NSDF) para notas médias/agudas
  var CLARITY_MIN_LOW = 0.60;     // limiar mais tolerante abaixo de LOW_FREQ_CUTOFF
  var LOW_FREQ_CUTOFF = 150;      // Hz — faixa da 5ª (A2 = 110) e da 6ª (E2 = 82,41)
  var HYSTERESIS_CENTS = 30;      // margem para não trocar de corda vizinha por ruído
  var LOCK_HYSTERESIS_CENTS = 60; // V.6: com lock ativo a margem sobe (não troca de corda afinando)
  var TARGET_STABLE_MS = 300;     // V.6: era 250 — tempo p/ trocar de CORDA no modo padrão
  var TARGET_STABLE_FREE_MS = 250;   // tempo p/ trocar de nota no cromático/leitura livre
  var TOLERANCE_CENTS = 3;        // tolerância para considerar "afinada"
  var LOCK_MS = 400;              // tempo contínuo dentro da tolerância para travar
  var UNLOCK_MS = 150;            // tempo fora da tolerância para destravar
  var ANALYSIS_INTERVAL_MS = 40;  // cadência fixa da análise (timer, não mais rAF)
  var IDLE_INTERVAL_MS = 80;      // V.6: cadência no hold profundo (economia de bateria)
  var HOLD_SLOW_MS = 1500;        // tempo em hold antes de cair para IDLE_INTERVAL_MS
  var SILENCE_KEEP_MS = 5000;     // hold não destrutivo: mantém leitura/alvo durante o decay
  var HOLD_DIM_MS = 400;          // silêncio (ms) para esmaecer o ponteiro (classe is-holding)
  var HPF_FREQ = 70;              // Hz — high-pass da cadeia (manuseio/vento/hum de 60 Hz)

  // ---- V.5: ponteiro do VU (calibre por aqui) ----
  // Tudo contado em TEMPO (ms), nunca em "quadros": a cadência real do laço variava
  // de 41 a 50 ms conforme a tela (60/90/120 Hz) e piorava sob throttling térmico,
  // então cada celular tinha um afinador diferente. O ponteiro parte de onde está e
  // segue o alvo com EMA dupla (calma na zona estável) + slew limitado por dt.
  var MEDIAN_WINDOW_MS = 250;     // janela da mediana ponderada (rejeita picos isolados)
  var MEDIAN_MIN_SAMPLES = 3;     // leituras mínimas para a mediana valer
  var ACQUIRE_MS = 150;           // acomodação do ataque após pegar a nota/alvo
  var EMA_ALPHA = 0.20;           // suavização EMA dos cents (fora da zona estável)
  var EMA_ALPHA_STABLE = 0.08;    // V.6: era 0.12 — ainda mais calma dentro da zona estável
  var STABLE_ZONE_CENTS = 6;      // |cents| <= 6 usa EMA_ALPHA_STABLE
  var MAX_SLEW_CENTS_PER_SEC = 120;  // slew rate do ponteiro (~4,8 cents a cada 40 ms)
  var SPIKE_CENTS = 45;           // salto por leitura que exige confirmação (tarraxa real
                                  // gira < ~30 cents/quadro; artefato de oitava salta 80+)
  var SPIKE_CONFIRM_MS = 350;     // tempo persistindo acima de SPIKE_CENTS p/ aceitar o salto

  // ---- V.6: acabamento (centro firme, ataque, oitava, leitura livre) ----
  // Nada aqui mexe nas garantias da V.5 (timer de 40 ms, portas em ms, hold de 5 s,
  // gate por envelope, decimação adaptativa e ignoreUntil do tom de referência).
  var DEADBAND_ENTER_CENTS = 1.2; // entra no centro (trava em 0) abaixo disso
  var DEADBAND_EXIT_CENTS = 2.0;  // só sai do centro acima disso (histerese)
  var ONSET_JUMP_RATIO = 2.5;     // salto de RMS (≈ +8 dB) que caracteriza pinçada nova
  var SUSTAIN_SETTLE_MS = 180;    // espera após o onset p/ ler a sustentação, não o ataque
  var SPIKE_DIRECTION_MS = 220;   // variação no mesmo sentido por este tempo = tarraxa real
  var SPIKE_MAX_CENTS = 250;      // acima disso é artefato (oitava/harmônico): exige 350 ms
  var OCTAVE_GUARD_CENTS = 60;    // tolerância ao comparar f/2 e 2f
  var OCTAVE_GUARD_MS = 450;      // escape: depois disso a leitura é aceita de qualquer forma
  var OCTAVE_CLARITY_MARGIN = 0.06;  // clareza que a candidata precisa ter a mais p/ vencer
  var STANDARD_FREE_ENTER_CENTS = 150;  // modo padrão: acima disso mostra a nota real
  var STANDARD_FREE_EXIT_CENTS = 100;   // volta p/ a corda solta abaixo disso (histerese)
                                        // (200/150 nunca disparava: no vão de 500 cents
                                        // entre duas cordas o máximo é 200 cents)
  var LOCK_CLARITY_MARGIN = 0.05; // com lock ativo, quadro mais fraco que isto não move o ponteiro
  var WEAK_LOCK_MS = 300;         // V.7.1: clareza fraca por este tempo destrava o selo "Afinada!"
  var RESUME_RETRY_MS = 700;      // V.7.1: intervalo para tentar religar o AudioContext suspenso
  var ARIA_THROTTLE_MS = 500;     // aria-valuenow no máximo 2x/s (era ~25x/s)

  var VU_LIMIT_CENTS = 50;        // fundo de escala do VU
  var VU_MAX_ANGLE = 60;          // graus para cada lado do VU
  var VU_RADIUS = 164;            // V.7: raio do arco no viewBox 320x190 (era 132). O pivô
                                  // continua em (160,172), então o arco sobe de y=40 para
                                  // y=8 e o ponteiro cresce junto (86,32% da altura do VU)
  var BEEP_FREQ = 1760;           // V.6: era 1320 — agora acima de MAX_FREQ (fora da faixa
                                  // analisada), então o bipe não pode virar leitura
  var BEEP_SECONDS = 0.07;
  var A4 = 440;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  // ---------- Elementos ----------
  var appEl = document.querySelector('.app');
  var toggleBtn = document.getElementById('toggleBtn');
  var toggleLabel = document.getElementById('toggleLabel');
  var modeStandard = document.getElementById('modeStandard');
  var modeChromatic = document.getElementById('modeChromatic');
  var soundToggle = document.getElementById('soundToggle');
  var vibrateToggle = document.getElementById('vibrateToggle');
  var statusEl = document.getElementById('status');
  var noteNameEl = document.getElementById('noteName');
  var inTuneBadge = document.getElementById('inTuneBadge');
  var vuEl = document.getElementById('vu');
  var vuSvg = document.getElementById('vuSvg');
  var needleEl = document.getElementById('vuNeedle');
  var hzEl = document.getElementById('hzValue');
  var centsEl = document.getElementById('centsValue');
  var liveStatusEl = document.getElementById('liveStatus');
  var stringsPanel = document.getElementById('stringsPanel');
  var stateChipEl = document.getElementById('stateChip');
  var micNoticeEl = document.getElementById('micNotice');

  if (!appEl || !toggleBtn || !toggleLabel || !vuEl || !needleEl) {
    return; // estrutura inesperada: não inicializa nada
  }

  var stringButtons = Array.prototype.slice.call(document.querySelectorAll('.string-btn'));
  var strings = stringButtons.map(function (btn) {
    return {
      el: btn,
      label: btn.getAttribute('data-note') || '',
      freq: parseFloat(btn.getAttribute('data-freq') || '0')
    };
  });

  // ---------- Estado ----------
  var state = {
    running: false,
    busy: false,
    mode: 'standard',
    sound: true,
    vibrate: typeof navigator.vibrate === 'function',
    audioCtx: null,
    stream: null,
    source: null,
    hpFilter: null,
    analyser: null,
    buffer: null,
    timerId: 0,
    lastAnalysis: 0,
    lastValid: 0,
    hasSignal: false,
    holding: false,
    ignoreUntil: 0,
    lastFreq: 0,
    pitchSamples: [],
    levelRef: 0,
    lastGateAt: 0,
    smoothCents: null,
    targetKey: '',
    activeString: -1,
    locked: false,
    inTuneSince: null,
    outSince: null,
    pendingKey: '',
    pendingSince: 0,
    displayCents: 0,
    lastAcceptedCents: null,
    pendingRaw: null,
    pendingRawSince: 0,
    pendingRawCount: 0,
    acquireStart: 0,
    lastStepAt: 0,
    // ---- V.6 ----
    prevRms: 0,
    onsetAt: 0,
    lastAcceptedFreq: 0,
    lastClarity: 0,
    spikeDir: 0,
    spikeDirSince: 0,
    octaveGuardSince: 0,
    octaveGuardFreq: 0,
    freeTarget: false,
    seedCents: false,
    snapped: false,
    lastAngleText: '',
    chipText: '',
    ariaAt: 0,
    cadenceMs: ANALYSIS_INTERVAL_MS,
    // ---- V.7.1 (anti-travamento) ----
    weakSince: 0,
    resumeAt: 0,
    resumeNotice: false
  };

  // Buffers reutilizados pelo detector (evita lixo de GC a cada frame)
  var prefixBuf = null;
  var nsdfBuf = null;
  var decimBuf = null;

  // ---------- Utilitários ----------
  function centsBetween(freq, refFreq) {
    return 1200 * Math.log2(freq / refFreq);
  }

  // Limita um valor de cents à escala do VU (fim de curso em ±VU_LIMIT_CENTS).
  function clampCents(cents) {
    if (cents > VU_LIMIT_CENTS) return VU_LIMIT_CENTS;
    if (cents < -VU_LIMIT_CENTS) return -VU_LIMIT_CENTS;
    return cents;
  }

  function centsToAngle(cents) {
    return (clampCents(cents) / VU_LIMIT_CENTS) * VU_MAX_ANGLE;
  }

  // Relógio monotônico (performance.now quando existe) para todas as portas em ms.
  function nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  // Converte um alpha de EMA calibrado em ANALYSIS_INTERVAL_MS para o dt real do
  // quadro: se o aparelho atrasar 80 ms, o alpha cresce para o ponteiro não ficar lento.
  function emaFactor(alpha, dtMs) {
    var ratio = clamp(dtMs / ANALYSIS_INTERVAL_MS, 0.5, 6);
    return 1 - Math.pow(1 - alpha, ratio);
  }

  // Mediana ponderada pela clareza (NSDF): uma leitura "meio confiável" (0,61)
  // pesa ~4x menos que uma leitura firme (0,95) e não arrasta a mediana.
  function weightedMedian(samples) {
    var arr = samples.slice().sort(function (a, b) { return a.freq - b.freq; });
    var total = 0;
    var i;
    for (i = 0; i < arr.length; i++) {
      total += arr[i].weight;
    }
    var acc = 0;
    var half = total / 2;
    for (i = 0; i < arr.length; i++) {
      acc += arr[i].weight;
      if (acc >= half) {
        return arr[i].freq;
      }
    }
    return arr[arr.length - 1].freq;
  }

  function formatCents(cents) {
    var rounded = Math.round(cents);
    if (rounded === 0) {
      return '0 cents';
    }
    return (rounded > 0 ? '+' : '') + rounded + ' cents';
  }

  function setStatus(text, isError) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.classList.toggle('is-error', !!isError);
  }

  function setLiveStatus(text) {
    if (liveStatusEl) liveStatusEl.textContent = text;
  }

  // ---------- Escala do VU (SVG) ----------
  // Pivô em (160, 172) no viewBox 320x190. Ângulo 0 = apontando para cima;
  // positivo = direita (agudo), negativo = esquerda (grave).
  function polar(angleDeg, radius) {
    var rad = (angleDeg * Math.PI) / 180;
    return {
      x: 160 + radius * Math.sin(rad),
      y: 172 - radius * Math.cos(rad)
    };
  }

  function arcPath(fromDeg, toDeg, radius) {
    var a = polar(fromDeg, radius);
    var b = polar(toDeg, radius);
    return 'M ' + a.x.toFixed(2) + ' ' + a.y.toFixed(2) +
      ' A ' + radius + ' ' + radius + ' 0 0 1 ' +
      b.x.toFixed(2) + ' ' + b.y.toFixed(2);
  }

  function svgEl(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    var key;
    for (key in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, key)) {
        el.setAttribute(key, attrs[key]);
      }
    }
    return el;
  }

  function svgText(x, y, content, attrs) {
    var base = {
      x: x,
      y: y,
      fill: 'rgba(255,255,255,0.55)',
      'font-size': '11',
      'font-weight': '700',
      'text-anchor': 'middle',
      'dominant-baseline': 'middle'
    };
    var key;
    if (attrs) {
      for (key in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, key)) {
          base[key] = attrs[key];
        }
      }
    }
    var el = svgEl('text', base);
    el.textContent = content;
    return el;
  }

  function buildVu() {
    if (!vuSvg) return;
    while (vuSvg.firstChild) {
      vuSvg.removeChild(vuSvg.firstChild);
    }

    var radius = VU_RADIUS;
    var tolAngle = centsToAngle(TOLERANCE_CENTS);

    // V.7 — escala sem faixa/barra contínua: o trilho branco e as duas faixas
    // laranja de grave/agudo saíram. Ficam só as marcações (ticks) ao longo do
    // arco, no tom do ponteiro (dourado #ffd700 = --gold), e o marcador central
    // verde da zona afinada (±TOLERANCE_CENTS).
    vuSvg.appendChild(svgEl('path', {
      d: arcPath(-tolAngle, tolAngle, radius),
      fill: 'none',
      stroke: '#00ff88',
      'stroke-width': 7,
      'stroke-linecap': 'round'
    }));

    // Ticks a cada 5 cents (maiores a cada 25) e rótulos a cada 25
    var c;
    var angle;
    var major;
    var p1;
    var p2;
    for (c = -VU_LIMIT_CENTS; c <= VU_LIMIT_CENTS; c += 5) {
      angle = centsToAngle(c);
      major = (c % 25) === 0;
      p1 = polar(angle, major ? radius - 28 : radius - 18);
      p2 = polar(angle, radius - 8);
      vuSvg.appendChild(svgEl('line', {
        x1: p1.x.toFixed(2),
        y1: p1.y.toFixed(2),
        x2: p2.x.toFixed(2),
        y2: p2.y.toFixed(2),
        stroke: c === 0 ? '#00ff88' : (major ? 'rgba(255,215,0,0.95)' : 'rgba(255,215,0,0.55)'),
        'stroke-width': major ? 3 : 1.8,
        'stroke-linecap': 'round'
      }));
      if (major) {
        var labelPos = polar(angle, radius - 46);
        vuSvg.appendChild(svgText(
          labelPos.x.toFixed(2),
          labelPos.y.toFixed(2),
          c > 0 ? '+' + c : String(c)
        ));
      }
    }

    // Legendas laterais
    var sideStyle = {
      fill: 'rgba(171,160,191,0.85)',
      'font-size': '10',
      'letter-spacing': '0.5'
    };
    vuSvg.appendChild(svgText(40, 170, '♭ GRAVE', sideStyle));
    vuSvg.appendChild(svgText(280, 170, 'AGUDO ♯', sideStyle));
  }

  // ---------- Áudio (Web Audio API) ----------
  function ensureContext() {
    if (!state.audioCtx) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      try {
        state.audioCtx = new Ctor({ latencyHint: 'interactive' });
      } catch (err) {
        try {
          state.audioCtx = new Ctor();
        } catch (err2) {
          return null;
        }
      }
    }
    if (state.audioCtx.state === 'suspended' && typeof state.audioCtx.resume === 'function') {
      state.audioCtx.resume().catch(function () {});
    }
    return state.audioCtx;
  }

  // Toca um tom curto direto na saída (não passa pelo microfone).
  function playTone(freq, duration, peak, type) {
    var ctx = ensureContext();
    if (!ctx || !isFinite(freq) || freq <= 0) return;
    var now = ctx.currentTime;
    var stopAt = now + Math.max(duration, 0.03);
    // V.5 — o alto-falante do celular fica a centímetros do microfone: enquanto
    // este tom toca, a análise é ignorada para o afinador não ouvir a si mesmo.
    state.ignoreUntil = nowMs() + (Math.max(duration, 0.03) * 1000) + 150;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(stopAt + 0.03);
    osc.onended = function () {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch (err) { /* já desconectado */ }
    };
  }

  // ---------- Detecção de pitch (autocorrelação normalizada / NSDF) ----------
  // A janela chega em buf (FFT_SIZE amostras). O sinal é decimado por média de
  // blocos (passa-baixa simples) antes da autocorrelação: mantém a precisão e
  // reduz ~4x o custo, viabilizando 4096 amostras a 25 análises/s.
  // V.5: gateRms (relativo ao piso de ruído), decimation (2 ou 4) e minFreq
  // (piso da busca de lag) chegam por parâmetro — ver handleAnalysis().
  // Retorna { freq, clarity }. freq = 0 quando não há pitch confiável
  // (silêncio abaixo do noise gate, ruído sem periodicidade ou fora da faixa).
  function detectPitch(buf, sampleRate, gateRms, decimation, minFreq) {
    var size = buf.length;
    var i;
    var rms = 0;
    for (i = 0; i < size; i++) {
      rms += buf[i] * buf[i];
    }
    rms = Math.sqrt(rms / size);
    if (rms < gateRms) {
      return { freq: 0, clarity: 0 };
    }

    // Decimação: média de factor amostras consecutivas
    var factor = decimation;
    if (size % factor !== 0) {
      factor = 1;
    }
    var decSize = size / factor;
    var decRate = sampleRate / factor;
    // V.6: aloca uma vez no tamanho máximo (size) — com três camadas de decimação
    // (4 / 2 / 1) alternar entre elas realocava o buffer a cada quadro.
    if (!decimBuf || decimBuf.length < size) {
      decimBuf = new Float32Array(size);
    }
    var d = decimBuf;
    var base;
    var sum;
    var j;
    for (i = 0; i < decSize; i++) {
      base = i * factor;
      sum = 0;
      for (j = 0; j < factor; j++) {
        sum += buf[base + j];
      }
      d[i] = sum / factor;
    }

    var maxLag = Math.floor(decRate / minFreq);
    if (maxLag > (decSize >> 1) - 1) {
      maxLag = (decSize >> 1) - 1;
    }
    // V.7.1 — começa 2 lags antes do piso nominal (MAX_FREQ) para um pico legítimo
    // no topo da faixa ficar no MIOLO da janela; em troca, um máximo encostado
    // nessa borda não é período (ver rejeição depois do laço).
    var minLag = Math.max(2, Math.floor(decRate / MAX_FREQ) - 2);
    var windowSize = decSize - maxLag;
    if (maxLag <= minLag + 2 || windowSize <= minLag) {
      return { freq: 0, clarity: 0 };
    }

    if (!prefixBuf || prefixBuf.length < size + 1) {
      prefixBuf = new Float64Array(size + 1);
    }
    if (!nsdfBuf || nsdfBuf.length < (size >> 1) + 2) {
      nsdfBuf = new Float32Array((size >> 1) + 2);
    }

    // Energia acumulada (prefixo) para normalizar a autocorrelação em O(1)
    prefixBuf[0] = 0;
    for (i = 0; i < decSize; i++) {
      prefixBuf[i + 1] = prefixBuf[i] + d[i] * d[i];
    }
    var e0 = prefixBuf[windowSize];

    var bestVal = -1;
    var bestLag = -1;
    var lag;
    var k;
    var r;
    var el;
    var denom;
    var v;
    for (lag = minLag; lag <= maxLag; lag++) {
      r = 0;
      for (k = 0; k < windowSize; k++) {
        r += d[k] * d[k + lag];
      }
      el = prefixBuf[lag + windowSize] - prefixBuf[lag];
      denom = e0 + el;
      v = denom > 0 ? (2 * r) / denom : 0;
      nsdfBuf[lag] = v;
      if (v > bestVal) {
        bestVal = v;
        bestLag = lag;
      }
    }

    if (bestLag <= minLag) {
      // Máximo na borda esquerda da janela = NSDF descendo monotonicamente: não
      // há período dentro da faixa analisada. Era assim que uma corda grave lida
      // pela camada de lags curtos virava "nota fantasma" (~1,57 kHz) e prendia o
      // afinador até reiniciar (corrigido na V.7.1).
      return { freq: 0, clarity: 0 };
    }

    // Limiar de clareza por faixa: a 5ª (A2 = 110 Hz) e a 6ª (E2 = 82,41 Hz)
    // perdem correlação mais rápido quando o som decai, então abaixo de
    // LOW_FREQ_CUTOFF o limiar cai para CLARITY_MIN_LOW (0,60).
    var bestFreq = decRate / bestLag;
    var clarityMin = bestFreq < LOW_FREQ_CUTOFF ? CLARITY_MIN_LOW : CLARITY_MIN;
    if (bestVal < clarityMin) {
      return { freq: 0, clarity: bestVal < 0 ? 0 : bestVal };
    }

    // Método de McLeod: usa o PRIMEIRO máximo local relevante, não o global.
    // Isso evita o erro de oitava (escolher 2x o período real) em cordas graves.
    var chosen = bestLag;
    var threshold = bestVal * 0.9;
    for (lag = minLag + 1; lag < maxLag; lag++) {
      if (nsdfBuf[lag] > nsdfBuf[lag - 1] &&
          nsdfBuf[lag] >= nsdfBuf[lag + 1] &&
          nsdfBuf[lag] >= threshold) {
        chosen = lag;
        break;
      }
    }

    // Interpolação parabólica do pico para precisão sub-amostra
    var y0 = chosen > minLag ? nsdfBuf[chosen - 1] : 0;
    var y1 = nsdfBuf[chosen];
    var y2 = chosen < maxLag ? nsdfBuf[chosen + 1] : 0;
    var shift = 0;
    var curv = y0 - 2 * y1 + y2;
    if (curv < 0) {
      shift = (0.5 * (y0 - y2)) / curv;
      if (shift > 0.5) shift = 0.5;
      if (shift < -0.5) shift = -0.5;
    }

    var period = chosen + shift;
    if (period <= 0) {
      return { freq: 0, clarity: bestVal };
    }
    var freq = decRate / period;
    if (freq < MIN_FREQ || freq > MAX_FREQ) {
      return { freq: 0, clarity: bestVal };
    }
    return { freq: freq, clarity: bestVal };
  }

  // ---------- Alvo da afinação (corda no modo padrão ou nota no cromático) ----------
  function resolveTarget(freq) {
    var i;
    if (state.mode === 'standard' && strings.length) {
      var best = -1;
      var bestAbs = Infinity;
      for (i = 0; i < strings.length; i++) {
        var c = Math.abs(centsBetween(freq, strings[i].freq));
        if (c < bestAbs) {
          bestAbs = c;
          best = i;
        }
      }
      // Histerese: só troca de corda se a nova estiver claramente mais perto,
      // impedindo o alvo de pular entre cordas vizinhas por ruído.
      var current = state.activeString;
      if (current >= 0 && current !== best && strings[current]) {
        var curAbs = Math.abs(centsBetween(freq, strings[current].freq));
        // V.6: com a leitura travada ("Afinada!") a margem sobe — um harmônico ou
        // ruído no decay não tira a corda em que o usuário está mexendo.
        var hyst = state.locked ? LOCK_HYSTERESIS_CENTS : HYSTERESIS_CENTS;
        if (curAbs <= bestAbs + hyst) {
          best = current;
        }
      }
      if (best < 0) best = 0;
      var s = strings[best];

      // V.6 — leitura livre no modo padrão: perto da boca/12ª casa (harmônico,
      // nota aguda) ou com a corda nova subindo, a nota fica longe das cordas
      // soltas; em vez de prender o ponteiro em +50 cents mostra a nota real.
      // Histerese 150 → 100 cents para não piscar na borda.
      var freeLimit = state.freeTarget ? STANDARD_FREE_EXIT_CENTS : STANDARD_FREE_ENTER_CENTS;
      if (bestAbs > freeLimit) {
        var free = chromaticTarget(freq);
        free.freeFromString = best;
        return free;
      }

      return { key: 'str-' + best, label: s.label, refFreq: s.freq, stringIndex: best };
    }

    return chromaticTarget(freq);
  }

  // Nota temperada mais próxima (A4 = 440 Hz) — usada no modo cromático e na
  // leitura livre do modo padrão (V.6).
  function chromaticTarget(freq) {
    var midi = 69 + 12 * Math.log2(freq / A4);
    var nearest = Math.round(midi);
    var ref = A4 * Math.pow(2, (nearest - 69) / 12);
    var name = NOTE_NAMES[((nearest % 12) + 12) % 12];
    var octave = Math.floor(nearest / 12) - 1;
    return { key: 'note-' + nearest, label: name + octave, refFreq: ref, stringIndex: -1 };
  }

  // ---------- Destaque de corda e estado "Afinada!" ----------
  function setActiveString(index) {
    if (state.activeString === index) return;
    state.activeString = index;
    for (var i = 0; i < strings.length; i++) {
      strings[i].el.classList.toggle('is-active', i === index);
      if (i !== index) {
        strings[i].el.classList.remove('is-in-tune');
      }
    }
  }

  // V.6 — corda "mais próxima" em leitura livre: destaque discreto (is-near) em
  // vez de "ativa", para não parecer que o afinador identificou aquela corda.
  function setNearString(index) {
    for (var i = 0; i < strings.length; i++) {
      strings[i].el.classList.toggle('is-near', i === index);
    }
  }

  // V.6 — chip de estado do medidor: explica o hold e a leitura livre.
  function setStateChip(text) {
    if (!stateChipEl) return;
    if (state.chipText === text) return;
    state.chipText = text;
    stateChipEl.textContent = text;
    stateChipEl.hidden = !text;
  }

  function updateStateChip() {
    if (state.holding) {
      setStateChip('sem som · segurando leitura');
    } else if (state.freeTarget) {
      setStateChip('fora das cordas soltas · nota real');
    } else {
      setStateChip('');
    }
  }

  function clearLock() {
    state.locked = false;
    state.inTuneSince = null;
    state.outSince = null;
    state.weakSince = 0;
    appEl.classList.remove('in-tune');
    if (inTuneBadge) {
      inTuneBadge.setAttribute('aria-hidden', 'true');
    }
    for (var i = 0; i < strings.length; i++) {
      strings[i].el.classList.remove('is-in-tune');
    }
    setLiveStatus('');
  }

  function onLock(target) {
    appEl.classList.add('in-tune');
    if (inTuneBadge) {
      inTuneBadge.setAttribute('aria-hidden', 'false');
    }
    if (target.stringIndex >= 0 && strings[target.stringIndex]) {
      strings[target.stringIndex].el.classList.add('is-in-tune');
    }
    setLiveStatus('Afinada: ' + target.label);

    if (state.sound) {
      playTone(BEEP_FREQ, BEEP_SECONDS, 0.11, 'sine');
    }
    if (state.vibrate && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(60);
      } catch (err) { /* aparelho recusou a vibração */ }
    }
  }

  // Exige permanência de LOCK_MS dentro de ±TOLERANCE_CENTS para travar
  // e de UNLOCK_MS fora para destravar (evita piscar o selo "Afinada!").
  function updateLock(now, target) {
    var inTolerance = Math.abs(state.smoothCents) <= TOLERANCE_CENTS;
    if (inTolerance) {
      state.outSince = null;
      if (!state.locked) {
        if (state.inTuneSince === null) {
          state.inTuneSince = now;
        }
        if (now - state.inTuneSince >= LOCK_MS) {
          state.locked = true;
          onLock(target);
        }
      }
    } else {
      state.inTuneSince = null;
      if (state.locked) {
        if (state.outSince === null) {
          state.outSince = now;
        }
        if (now - state.outSince >= UNLOCK_MS) {
          clearLock();
        }
      }
    }
  }

  // Esmaece o ponteiro quando o som enfraquece (hold) — o valor lido continua na
  // tela; só a intensidade visual avisa que não há som novo entrando.
  function setHolding(holding) {
    if (state.holding === holding) return;
    state.holding = holding;
    appEl.classList.toggle('is-holding', !!holding);
    updateStateChip();
    if (stateChipEl) {
      setLiveStatus(holding ? 'Sem som: mantendo a última leitura' : '');
    }
  }

  // V.5 — limpeza suave (hold não destrutivo): guarda a corda ativa, o alvo e a
  // histerese. Só os textos vão para "--", para o próximo toque não recomeçar do
  // zero (na V.4 o reset em 1,5 s apagava alvo/histórico entre duas palhetadas).
  function clearReading() {
    state.hasSignal = false;
    state.pitchSamples = [];
    state.smoothCents = null;
    state.acquireStart = 0;
    state.lastAcceptedCents = null;
    state.pendingKey = '';
    state.pendingSince = 0;
    resetSpike();
    state.octaveGuardSince = 0;
    state.octaveGuardFreq = 0;
    state.snapped = false;
    // V.7.1 — depois de SILENCE_KEEP_MS o afinador volta para a camada completa
    // (não herda uma leitura aguda antiga que o prendia em lags curtos)
    state.lastFreq = 0;
    state.lastAcceptedFreq = 0;
    state.lastClarity = 0;
    state.weakSince = 0;
    clearLock();
    if (noteNameEl) noteNameEl.textContent = '--';
    if (hzEl) hzEl.textContent = '— Hz';
    if (centsEl) centsEl.textContent = '— cents';
    vuEl.setAttribute('aria-valuenow', String(Math.round(state.displayCents)));
  }

  // Reset completo (iniciar/parar/trocar modo): limpa leitura e volta o ponteiro ao centro.
  function resetDisplay() {
    clearReading();
    state.targetKey = '';
    state.lastFreq = 0;
    state.levelRef = 0;
    state.lastGateAt = 0;
    state.lastStepAt = 0;
    state.ignoreUntil = 0;
    state.prevRms = 0;
    state.onsetAt = 0;
    state.lastAcceptedFreq = 0;
    state.lastClarity = 0;
    state.freeTarget = false;
    state.seedCents = false;
    state.snapped = false;
    state.lastAngleText = '0.0';
    state.ariaAt = 0;
    state.cadenceMs = ANALYSIS_INTERVAL_MS;
    state.weakSince = 0;
    state.resumeAt = 0;
    state.resumeNotice = false;
    setActiveString(-1);
    setNearString(-1);
    setHolding(false);
    updateStateChip();
    state.displayCents = 0;
    needleEl.style.setProperty('--angle', '0deg');
    vuEl.setAttribute('aria-valuenow', '0');
  }

  function resetPitchState() {
    state.lastValid = 0;
    resetDisplay();
  }

  // ---------- Laço de análise em tempo real ----------
  function bufferRms(buf) {
    var sum = 0;
    var i;
    for (i = 0; i < buf.length; i++) {
      sum += buf[i] * buf[i];
    }
    return Math.sqrt(sum / buf.length);
  }

  // V.5 — gate adaptativo por envelope de nível: a referência sobe na hora até o
  // RMS do quadro e decai com meia-vida NOISE_REF_HALF_LIFE_MS; o gate é 6%
  // (-24 dB) dessa referência, com piso absoluto NOISE_GATE_RMS. Ganho baixo de
  // microfone de celular passa (gate acompanha o envelope do aparelho), o ruído
  // de fundo 24 dB abaixo do último som é cortado e nada bloqueia a si mesmo.
  function currentGate(now, rms) {
    var dt = state.lastGateAt ? clamp(now - state.lastGateAt, 0, 500) : ANALYSIS_INTERVAL_MS;
    state.lastGateAt = now;
    var decay = Math.pow(0.5, dt / NOISE_REF_HALF_LIFE_MS);
    var ref = (state.levelRef || 0) * decay;
    if (rms > ref) {
      ref = rms;
    }
    state.levelRef = ref;
    return Math.max(NOISE_GATE_RMS, ref * NOISE_GATE_REL);
  }

  // V.6 — camada de decimação conforme a altura: 4 (graves), 2 (médias) e 1
  // (agudas: 12ª casa e harmônicos, onde 1 lag a 12 kHz valia ~95 cents).
  // retryBelow é o piso da camada: se a leitura cair fora dela, refaz na de baixo.
  function decimationTier(lastFreq) {
    if (lastFreq >= ULTRA_CUTOFF_FREQ) {
      return { factor: DECIMATION_ULTRA, minFreq: ULTRA_SEARCH_MIN_FREQ, retryBelow: ULTRA_CUTOFF_FREQ };
    }
    if (lastFreq >= DECIMATION_CUTOFF_FREQ) {
      return { factor: DECIMATION_HIGH, minFreq: HIGH_SEARCH_MIN_FREQ, retryBelow: DECIMATION_CUTOFF_FREQ };
    }
    return { factor: DECIMATION, minFreq: MIN_FREQ, retryBelow: 0 };
  }

  function resetSpike() {
    state.pendingRaw = null;
    state.pendingRawSince = 0;
    state.pendingRawCount = 0;
    state.spikeDir = 0;
    state.spikeDirSince = 0;
  }

  function handleAnalysis(now) {
    if (!state.analyser || !state.buffer || !state.audioCtx) return;

    // V.7.1 — se o sistema suspender o AudioContext (interrupção de ligação, tela
    // bloqueada, outro app usando o microfone), tenta religar em vez de ficar em
    // hold para sempre exigindo "Iniciar Afinador" de novo.
    if (state.audioCtx.state !== 'running' && typeof state.audioCtx.resume === 'function') {
      if (!state.resumeAt || now - state.resumeAt >= RESUME_RETRY_MS) {
        state.resumeAt = now;
        try {
          var resuming = state.audioCtx.resume();
          if (resuming && typeof resuming.catch === 'function') resuming.catch(function () {});
        } catch (err) { /* tenta de novo no próximo ciclo */ }
        if (!state.resumeNotice) {
          state.resumeNotice = true;
          setStatus('O áudio do aparelho foi interrompido — religando…');
        }
      }
    } else if (state.resumeNotice && state.audioCtx.state === 'running') {
      state.resumeNotice = false;
      setStatus('Ouvindo o microfone… toque uma corda perto do aparelho.');
    }

    // Enquanto o próprio aparelho toca um tom (bipe de confirmação ou tom de
    // referência da corda) o alto-falante está na frente do microfone: ignora a
    // janela sem envelhecer o hold.
    if (now < state.ignoreUntil) {
      state.lastValid = now;
      state.prevRms = 0;   // V.6: não confundir a volta do tom com um ataque novo
      return;
    }

    state.analyser.getFloatTimeDomainData(state.buffer);
    var rms = bufferRms(state.buffer);
    var gate = currentGate(now, rms);
    if (rms >= gate) {
      state.cadenceMs = ANALYSIS_INTERVAL_MS;   // som presente: cadência cheia
    }

    // V.6 — detector de ataque: salto forte de RMS = pinçada nova. Descarta o
    // ciclo anterior e marca o onset; a mediana só volta a ser alimentada depois
    // de SUSTAIN_SETTLE_MS, então a leitura vem da sustentação, não do transiente.
    var prevRms = state.prevRms || 0;
    state.prevRms = rms;
    if (rms >= gate && prevRms > 0 && rms >= prevRms * ONSET_JUMP_RATIO) {
      state.onsetAt = now;
      state.pitchSamples = [];
      state.acquireStart = 0;
      state.lastAcceptedCents = null;
      state.seedCents = false;
      state.snapped = false;
      state.octaveGuardSince = 0;
      resetSpike();
    }

    // V.5/V.6/V.7.1 — decimação adaptativa em três camadas (4 / 2 / 1). A camada
    // vem da última frequência ACEITA (o lastFreq guardava também leitura
    // transitória/ruidosa e podia prender o afinador na camada de lags curtos).
    var tier = decimationTier(state.lastAcceptedFreq || state.lastFreq);
    var result = detectPitch(state.buffer, state.audioCtx.sampleRate, gate, tier.factor, tier.minFreq);
    if (tier.retryBelow && (!result.freq || result.freq < tier.retryBelow)) {
      if (tier.factor === DECIMATION_ULTRA) {
        result = detectPitch(state.buffer, state.audioCtx.sampleRate, gate, DECIMATION_HIGH, HIGH_SEARCH_MIN_FREQ);
      }
      if (!result.freq || result.freq < DECIMATION_CUTOFF_FREQ) {
        result = detectPitch(state.buffer, state.audioCtx.sampleRate, gate, DECIMATION, MIN_FREQ);
      }
    }

    // V.6/V.7.1 — as camadas 2 e 1 buscam lags curtos, onde o NSDF de uma corda
    // grave ainda é alto (~0,9) e podia devolver uma nota aguda fantasma (o "G6"
    // que apareceu no teste). Se a leitura foge da última aceita — ou se ainda
    // não há leitura aceita — confere na camada completa (fator 4, 55–1600 Hz) e,
    // divergindo, fica com ela.
    if (result.freq && tier.factor !== DECIMATION &&
        (!state.lastAcceptedFreq ||
         Math.abs(centsBetween(state.lastAcceptedFreq, result.freq)) > 300)) {
      var crossCheck = detectPitch(state.buffer, state.audioCtx.sampleRate, gate, DECIMATION, MIN_FREQ);
      if (crossCheck.freq && Math.abs(centsBetween(crossCheck.freq, result.freq)) > 50) {
        result = crossCheck;
      }
    }

    if (!result.freq) {
      // V.5 — hold não destrutivo: a leitura fica na tela e o ponteiro só esmaece
      // (classe is-holding) depois de HOLD_DIM_MS; os textos só são limpos após
      // SILENCE_KEEP_MS, preservando corda/alvo/histerese para o próximo toque.
      if (state.hasSignal) {
        var quiet = now - state.lastValid;
        if (quiet >= HOLD_DIM_MS && state.locked) {
          clearLock();   // selo "Afinada!" some junto com o esmaecer do ponteiro
        }
        setHolding(quiet >= HOLD_DIM_MS);
        if (quiet >= SILENCE_KEEP_MS) {
          clearReading();
          setHolding(false);
        } else if (quiet >= HOLD_SLOW_MS) {
          state.cadenceMs = IDLE_INTERVAL_MS;   // V.6: hold profundo economiza bateria
        }
      }
      return;
    }

    state.lastFreq = result.freq;
    state.lastValid = now;
    state.hasSignal = true;
    state.cadenceMs = ANALYSIS_INTERVAL_MS;
    setHolding(false);

    // V.6 — acomodação da sustentação: depois de uma pinçada, ignora o ataque
    if (state.onsetAt && now - state.onsetAt < SUSTAIN_SETTLE_MS) {
      return;
    }

    // V.6 — guarda de oitava: 2f ou f/2 da última frequência aceita com clareza
    // não melhor é artefato de decay/harmônico, não nota nova. Tem escape por
    // tempo (OCTAVE_GUARD_MS), então harmônico de 12ª casa e troca real passam.
    if (state.lastAcceptedFreq > 0) {
      var octRatio = result.freq / state.lastAcceptedFreq;
      var nearOctave = (octRatio > 1.9 && octRatio < 2.1) || (octRatio > 0.475 && octRatio < 0.525);
      if (nearOctave && result.clarity < state.lastClarity + OCTAVE_CLARITY_MARGIN) {
        if (!state.octaveGuardSince ||
            Math.abs(centsBetween(result.freq, state.octaveGuardFreq)) > OCTAVE_GUARD_CENTS) {
          state.octaveGuardSince = now;
          state.octaveGuardFreq = result.freq;
        }
        if (now - state.octaveGuardSince < OCTAVE_GUARD_MS) {
          return;
        }
      } else if (!nearOctave) {
        state.octaveGuardSince = 0;
      }
    }

    // V.6 — com a leitura travada, quadro de clareza fraca só segura a tela
    var resultClarityMin = result.freq < LOW_FREQ_CUTOFF ? CLARITY_MIN_LOW : CLARITY_MIN;
    if (state.locked && result.clarity < resultClarityMin + LOCK_CLARITY_MARGIN) {
      // V.7.1 — não deixa o selo "Afinada!" preso com leitura fraca: se a clareza
      // não voltar em WEAK_LOCK_MS, destrava (a tela segue no hold normal).
      if (!state.weakSince) {
        state.weakSince = now;
      }
      if (now - state.weakSince >= WEAK_LOCK_MS) {
        clearLock();
        state.weakSince = 0;
      }
      return;
    }
    state.weakSince = 0;

    var target = resolveTarget(result.freq);
    if (target.key !== state.targetKey) {
      // Um pico transitório (ataque da palhetada, harmônico) não pode trocar o
      // alvo e jogar o ponteiro: exige leituras concordantes por TARGET_STABLE_MS
      // (300 ms para corda; 250 ms para nota livre/cromática).
      if (target.key === state.pendingKey) {
        if (state.pendingSince === 0) {
          state.pendingSince = now;
        }
      } else {
        state.pendingKey = target.key;
        state.pendingSince = now;
      }
      var stableMs = target.key.indexOf('str-') === 0 ? TARGET_STABLE_MS : TARGET_STABLE_FREE_MS;
      if (now - state.pendingSince < stableMs) {
        return;
      }
      var continuous = state.lastAcceptedFreq > 0 &&
        Math.abs(centsBetween(state.lastAcceptedFreq, result.freq)) < 100;
      state.targetKey = target.key;
      state.pendingKey = '';
      state.pendingSince = 0;
      if (!continuous) {
        // nota nova: recomeça a mediana
        state.pitchSamples = [];
        state.acquireStart = 0;
      }
      // V.6 — com continuidade de altura (tarraxa subindo e cruzando cordas) as
      // amostras são mantidas e o ponteiro é semeado nos cents reais do novo alvo:
      // antes o ponteiro zerava e abria ~400 ms de buraco a cada corda cruzada.
      state.lastAcceptedCents = null;
      state.seedCents = true;
      state.snapped = false;
      resetSpike();
      clearLock();
      state.freeTarget = (state.mode === 'standard' && target.stringIndex < 0);
      setActiveString(target.stringIndex);
      setNearString(state.freeTarget ? target.freeFromString : -1);
      updateStateChip();
      if (noteNameEl) noteNameEl.textContent = target.label;
    } else if (state.pendingKey !== '') {
      state.pendingKey = '';
      state.pendingSince = 0;
    }

    // V.6 — mediana ponderada pela clareza AO QUADRADO dentro de MEDIAN_WINDOW_MS
    // (peso normalizado pelo próprio limiar: leitura colada no limiar quase não
    // pesa, leitura firme domina a mediana).
    if (!state.pitchSamples.length) {
      state.acquireStart = now;
    }
    var normClarity = clamp((result.clarity - resultClarityMin) / (1 - resultClarityMin), 0, 1);
    state.pitchSamples.push({
      freq: result.freq,
      weight: Math.max(0.05, normClarity * normClarity),
      t: now
    });
    while (state.pitchSamples.length && now - state.pitchSamples[0].t > MEDIAN_WINDOW_MS) {
      state.pitchSamples.shift();
    }

    // Acomodação do ataque: só começa a mover o ponteiro ACQUIRE_MS depois de a
    // primeira leitura chegar (dá tempo do transiente da palhetada assentar).
    if (now - state.acquireStart < ACQUIRE_MS || state.pitchSamples.length < MEDIAN_MIN_SAMPLES) {
      return;
    }

    var stableFreq = weightedMedian(state.pitchSamples);
    var rawCents = centsBetween(stableFreq, target.refFreq);

    // V.6 — separa pico/ruído de variação real considerando a DIREÇÃO:
    //  - até SPIKE_CENTS: acompanha na hora (tarraxa lenta, trêmulo);
    //  - acima, até SPIKE_MAX_CENTS: é tarraxa de verdade se a variação estiver do
    //    mesmo lado de lastAccepted por SPIKE_DIRECTION_MS — não exige ficar
    //    parada, então apertar a tarraxa de forma contínua não trava mais (na V.5
    //    o pitch subindo reiniciava a confirmação e o ponteiro ficava preso);
    //  - acima de SPIKE_MAX_CENTS: artefato (oitava/harmônico) → 350 ms estável
    //    ou 700 ms de variação monotônica (tarraxa muito rápida).
    var targetCents;
    if (state.lastAcceptedCents === null) {
      state.lastAcceptedCents = rawCents;
      resetSpike();
      targetCents = rawCents;
    } else if (Math.abs(rawCents - state.lastAcceptedCents) <= SPIKE_CENTS) {
      state.lastAcceptedCents = rawCents;
      resetSpike();
      targetCents = rawCents;
    } else {
      var delta = rawCents - state.lastAcceptedCents;
      var dir = delta > 0 ? 1 : -1;
      if (state.spikeDir !== dir || !state.spikeDirSince) {
        state.spikeDir = dir;
        state.spikeDirSince = now;
      }
      var persistMs = now - state.spikeDirSince;
      var confirmed;
      if (Math.abs(delta) > SPIKE_MAX_CENTS) {
        if (state.pendingRaw !== null &&
            Math.abs(rawCents - state.pendingRaw) <= SPIKE_CENTS) {
          state.pendingRawCount += 1;
        } else {
          state.pendingRaw = rawCents;
          state.pendingRawSince = now;
          state.pendingRawCount = 1;
        }
        confirmed = (state.pendingRawCount >= 2 && now - state.pendingRawSince >= SPIKE_CONFIRM_MS) ||
          persistMs >= SPIKE_CONFIRM_MS * 2;
      } else {
        confirmed = persistMs >= SPIKE_DIRECTION_MS;
      }
      if (confirmed) {
        state.lastAcceptedCents = rawCents;
        resetSpike();
        targetCents = rawCents;
      } else {
        targetCents = state.lastAcceptedCents;
      }
    }

    // V.6 — referência de continuidade/clareza = última leitura aceita
    if (state.lastAcceptedCents === rawCents) {
      state.lastAcceptedFreq = stableFreq;
      state.lastClarity = result.clarity;
    }

    // Ponteiro parte de onde está (nunca salta para a leitura bruta) e segue o
    // alvo com EMA (mais calma perto de zero) + slew limitado pelo dt real, sempre
    // dentro da escala do VU.
    if (state.seedCents) {
      // V.6 — primeiro quadro no alvo novo: começa na posição real da leitura
      state.seedCents = false;
      state.smoothCents = clampCents(rawCents);
    }
    if (state.smoothCents === null) {
      state.smoothCents = state.displayCents;
    }
    var dt = state.lastStepAt ? clamp(now - state.lastStepAt, 10, 250) : ANALYSIS_INTERVAL_MS;
    state.lastStepAt = now;
    var alpha = Math.abs(state.smoothCents) <= STABLE_ZONE_CENTS ? EMA_ALPHA_STABLE : EMA_ALPHA;
    var nextCents = state.smoothCents + (targetCents - state.smoothCents) * emaFactor(alpha, dt);
    var maxStep = MAX_SLEW_CENTS_PER_SEC * dt / 1000;
    var step = clamp(nextCents - state.smoothCents, -maxStep, maxStep);
    state.smoothCents = clampCents(state.smoothCents + step);

    // V.6 — zona morta com histerese: com a corda afinada o ponteiro trava em 0
    // (entra em ±1,2 cent, só sai acima de 2,0 cents). O valor filtrado continua
    // correndo por baixo — só a exibição é travada — para não atrasar a saída.
    if (state.snapped) {
      if (Math.abs(state.smoothCents) > DEADBAND_EXIT_CENTS) {
        state.snapped = false;
      }
    } else if (Math.abs(state.smoothCents) <= DEADBAND_ENTER_CENTS) {
      state.snapped = true;
    }

    var shownCents = state.snapped ? 0 : state.smoothCents;
    state.displayCents = shownCents;
    var shownFreq = target.refFreq * Math.pow(2, shownCents / 1200);

    setActiveString(target.stringIndex);
    if (noteNameEl && noteNameEl.textContent !== target.label) noteNameEl.textContent = target.label;
    var hzText = shownFreq.toFixed(1) + ' Hz';
    if (hzEl && hzEl.textContent !== hzText) hzEl.textContent = hzText;
    var centsText = formatCents(shownCents);
    if (centsEl && centsEl.textContent !== centsText) centsEl.textContent = centsText;
    // V.6 — ângulo arredondado em 0,1° e só escrito quando muda (menos repaint)
    var angleText = centsToAngle(shownCents).toFixed(1);
    if (state.lastAngleText !== angleText) {
      state.lastAngleText = angleText;
      needleEl.style.setProperty('--angle', angleText + 'deg');
    }
    // V.6 — aria-valuenow no máximo a cada ARIA_THROTTLE_MS (era ~25x/s)
    if (now - state.ariaAt >= ARIA_THROTTLE_MS) {
      state.ariaAt = now;
      vuEl.setAttribute('aria-valuenow', String(Math.round(shownCents)));
    }

    updateLock(now, target);
  }

  // V.5 — cadência fixa em timer (40 ms). Antes o laço vivia dentro do rAF: em
  // tela de 60 Hz a checagem de 35 ms só passava a cada 3 quadros (50 ms), em
  // 120 Hz a cada 5 (41,7 ms) — a taxa real variava por aparelho e caía sob
  // throttling térmico, mudando a duração de todas as janelas do afinador.
  function stopLoop() {
    if (state.timerId) {
      clearTimeout(state.timerId);
      state.timerId = 0;
    }
  }

  function startLoop() {
    stopLoop();
    state.lastAnalysis = 0;
    var tick = function () {
      if (!state.running) return;
      var now = nowMs();
      state.lastAnalysis = now;
      try {
        handleAnalysis(now);
      } catch (err) {
        // uma falha pontual de leitura não pode derrubar o afinador
      }
      if (state.running) {
        state.timerId = window.setTimeout(tick, state.cadenceMs);
      }
    };
    state.timerId = window.setTimeout(tick, state.cadenceMs);
  }

  function updateToggleButton() {
    toggleBtn.classList.toggle('is-running', state.running);
    toggleBtn.setAttribute('aria-pressed', state.running ? 'true' : 'false');
    toggleLabel.textContent = state.running ? 'Parar' : 'Iniciar Afinador';
  }

  function handleMicError(err) {
    var name = (err && err.name) || '';
    var msg;
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
      msg = 'Permissão de microfone negada. Libere o microfone nas configurações do navegador (ícone de cadeado na barra de endereço) e toque em Iniciar Afinador novamente.';
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      msg = 'Nenhum microfone encontrado neste aparelho. Conecte ou ative um microfone e tente novamente.';
    } else if (name === 'NotReadableError' || name === 'TrackStartError') {
      msg = 'O microfone está em uso por outro aplicativo. Feche quem estiver usando o microfone e tente novamente.';
    } else if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
      msg = 'Não foi possível configurar o microfone com os parâmetros necessários. Tente outro microfone.';
    } else if (name === 'AbortError') {
      msg = 'A captura de áudio foi interrompida. Tente novamente.';
    } else {
      msg = 'Não foi possível acessar o microfone (' + (name || 'erro desconhecido') + '). Verifique se a página está em HTTPS e tente novamente.';
    }
    setStatus(msg, true);
  }

  // ---------- Microfone: escolha, constraints e diagnóstico ----------
  // V.5 — no celular há vários microfones e o padrão pode ser o do caminho de
  // "chamada" (com cancelamento de eco/AGC/supressão). Preferimos um microfone com
  // rótulo que não indique processamento de voz. Antes da permissão os rótulos vêm
  // vazios: nesse caso devolve null e o navegador escolhe o padrão.
  function pickMicrophone() {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') {
      return Promise.resolve(null);
    }
    return navigator.mediaDevices.enumerateDevices().then(function (list) {
      var mics = (list || []).filter(function (d) {
        return d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default';
      });
      var labeled = mics.filter(function (d) { return !!d.label; });
      if (!labeled.length) return null;
      var processed = /(comunica|voice|voz|call|chamada|headset|fone|bluetooth|hands|confer)/i;
      var raw = labeled.filter(function (d) { return !processed.test(d.label); });
      return (raw[0] || labeled[0]).deviceId;
    }).catch(function () { return null; });
  }

  // Pede o microfone cru: as flags são "ideal" (o sistema pode ignorar) e vão
  // também em `advanced`, que alguns Androids respeitam melhor.
  function audioConstraints(deviceId) {
    var audio = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
      sampleRate: 48000,
      advanced: [
        { echoCancellation: false },
        { noiseSuppression: false },
        { autoGainControl: false }
      ]
    };
    if (deviceId) {
      audio.deviceId = { ideal: deviceId };
    }
    return { audio: audio, video: false };
  }

  function requestStream() {
    return pickMicrophone().then(function (deviceId) {
      return navigator.mediaDevices.getUserMedia(audioConstraints(deviceId)).catch(function (err) {
        var name = (err && err.name) || '';
        if (name === 'OverconstrainedError' || name === 'NotSupportedError' || name === 'TypeError') {
          // aparelho não aceitou alguma restrição: cai para o pedido mínimo
          return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        }
        throw err;
      });
    });
  }

  // O sistema pode manter o processamento ligado mesmo com as flags acima
  // (Safari/iOS e vários Androids). Devolve a frase para a linha fixa #micNotice
  // (V.6: antes ia no texto de status, que a próxima mensagem sobrescrevia).
  function processingNotice(stream) {
    var track = stream && stream.getAudioTracks ? stream.getAudioTracks()[0] : null;
    if (!track || typeof track.getSettings !== 'function') return '';
    var s = track.getSettings() || {};
    var on = [];
    if (s.echoCancellation) on.push('cancelamento de eco');
    if (s.noiseSuppression) on.push('supressão de ruído');
    if (s.autoGainControl) on.push('ganho automático');
    if (!on.length) return '';
    return 'O aparelho manteve ' + on.join(', ') + ' ligado(s): se o ponteiro oscilar, ' +
      'use o microfone do fone com fio ou desligue o Processamento de Voz do sistema.';
  }

  // ---------- Ligar / desligar o afinador ----------
  function startTuner() {
    if (state.running || state.busy) return;

    if (window.isSecureContext === false) {
      setStatus('O microfone só funciona em página HTTPS (ou localhost). Acesse por https://sosseo.com.br/demo/afinador/.', true);
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setStatus('Este navegador não permite captar o microfone. Abra em Chrome, Edge, Firefox ou Safari atualizados.', true);
      return;
    }
    var ctx = ensureContext();
    if (!ctx) {
      setStatus('A Web Audio API não está disponível neste navegador.', true);
      return;
    }

    state.busy = true;
    toggleBtn.disabled = true;
    toggleLabel.textContent = 'Aguardando permissão…';
    setStatus('Solicitando permissão do microfone. Toque em “Permitir” na janela do navegador.');

    requestStream().then(function (stream) {
      state.busy = false;
      toggleBtn.disabled = false;
      state.stream = stream;

      var track = stream.getAudioTracks ? stream.getAudioTracks()[0] : null;
      if (track) {
        track.onended = function () {
          if (state.running) {
            stopTuner();
            setStatus('O microfone foi desconectado ou liberado pelo sistema. Toque em Iniciar Afinador para tentar de novo.', true);
          }
        };
      }

      if (state.audioCtx && state.audioCtx.state === 'suspended' &&
          typeof state.audioCtx.resume === 'function') {
        state.audioCtx.resume().catch(function () {});
      }

      state.source = ctx.createMediaStreamSource(stream);

      // V.5 — passa-alta em 70 Hz antes do detector: corta manuseio, vento e o hum
      // de 60 Hz da rede, que entravam direto no NSDF e puxavam o pico de lag.
      state.hpFilter = ctx.createBiquadFilter();
      state.hpFilter.type = 'highpass';
      state.hpFilter.frequency.value = HPF_FREQ;
      state.hpFilter.Q.value = 0.7;

      state.analyser = ctx.createAnalyser();
      state.analyser.fftSize = FFT_SIZE;
      state.analyser.smoothingTimeConstant = 0;   // só afeta dados de frequência
      state.source.connect(state.hpFilter);
      state.hpFilter.connect(state.analyser);
      state.buffer = new Float32Array(state.analyser.fftSize);

      state.running = true;
      resetDisplay();
      updateToggleButton();
      var notice = processingNotice(stream);
      if (micNoticeEl) {
        micNoticeEl.textContent = notice;
        micNoticeEl.hidden = !notice;
      }
      setStatus('Ouvindo o microfone… toque uma corda perto do aparelho.');
      startLoop();
    }).catch(function (err) {
      state.busy = false;
      toggleBtn.disabled = false;
      updateToggleButton();
      handleMicError(err);
    });
  }

  function stopTuner() {
    state.running = false;
    stopLoop();
    if (state.source) {
      try { state.source.disconnect(); } catch (err) { /* já desconectado */ }
      state.source = null;
    }
    if (state.hpFilter) {
      try { state.hpFilter.disconnect(); } catch (err) { /* já desconectado */ }
      state.hpFilter = null;
    }
    if (state.analyser) {
      try { state.analyser.disconnect(); } catch (err) { /* já desconectado */ }
      state.analyser = null;
    }
    if (state.stream) {
      var tracks = state.stream.getTracks ? state.stream.getTracks() : [];
      for (var i = 0; i < tracks.length; i++) {
        try { tracks[i].stop(); } catch (err) { /* faixa já encerrada */ }
      }
      state.stream = null;
    }
    state.buffer = null;
    resetDisplay();
    updateToggleButton();
  }

  function setMode(mode) {
    if (mode !== 'standard' && mode !== 'chromatic') return;
    if (state.mode === mode) return;
    state.mode = mode;

    if (modeStandard && modeChromatic) {
      modeStandard.classList.toggle('is-selected', mode === 'standard');
      modeChromatic.classList.toggle('is-selected', mode === 'chromatic');
      modeStandard.setAttribute('aria-checked', mode === 'standard' ? 'true' : 'false');
      modeChromatic.setAttribute('aria-checked', mode === 'chromatic' ? 'true' : 'false');
    }
    if (stringsPanel) {
      stringsPanel.hidden = (mode !== 'standard');
    }

    resetPitchState();
    resetDisplay();
    if (state.running) {
      setStatus(mode === 'standard'
        ? 'Modo padrão E-A-D-G-B-E ativo: o afinador identifica a corda pelo som.'
        : 'Modo cromático ativo: qualquer nota é identificada.');
    }
  }

  // ---------- Eventos ----------
  toggleBtn.addEventListener('click', function () {
    if (state.busy) return;
    if (state.running) {
      stopTuner();
      setStatus('Afinador parado. O microfone foi liberado.');
    } else {
      startTuner();
    }
  });

  if (modeStandard) {
    modeStandard.addEventListener('click', function () { setMode('standard'); });
  }
  if (modeChromatic) {
    modeChromatic.addEventListener('click', function () { setMode('chromatic'); });
  }

  if (soundToggle) {
    soundToggle.addEventListener('click', function () {
      state.sound = !state.sound;
      soundToggle.classList.toggle('is-on', state.sound);
      soundToggle.setAttribute('aria-pressed', state.sound ? 'true' : 'false');
      if (state.sound) {
        playTone(BEEP_FREQ, BEEP_SECONDS, 0.1, 'sine');
      }
    });
  }

  if (vibrateToggle) {
    if (typeof navigator.vibrate !== 'function') {
      state.vibrate = false;
      vibrateToggle.classList.remove('is-on');
      vibrateToggle.classList.add('is-disabled');
      vibrateToggle.setAttribute('aria-pressed', 'false');
      vibrateToggle.disabled = true;
      vibrateToggle.title = 'Vibração não suportada neste aparelho';
    } else {
      vibrateToggle.addEventListener('click', function () {
        state.vibrate = !state.vibrate;
        vibrateToggle.classList.toggle('is-on', state.vibrate);
        vibrateToggle.setAttribute('aria-pressed', state.vibrate ? 'true' : 'false');
        if (state.vibrate) {
          try { navigator.vibrate(40); } catch (err) { /* ignora */ }
        }
      });
    }
  }

  // Cordas: tom de referência via OscillatorNode + marcação visual da corda alvo
  stringButtons.forEach(function (btn, index) {
    btn.addEventListener('click', function () {
      var s = strings[index];
      if (!s || !isFinite(s.freq) || s.freq <= 0) return;
      for (var i = 0; i < strings.length; i++) {
        var selected = (i === index);
        strings[i].el.classList.toggle('is-selected', selected);
        strings[i].el.setAttribute('aria-pressed', selected ? 'true' : 'false');
      }
      playTone(s.freq, 1.4, 0.2, 'triangle');
      setStatus('Tom de referência: ' + s.label + ' (' + s.freq.toFixed(1) + ' Hz). Toque em Iniciar Afinador para comparar com o seu instrumento.');
    });
  });

  // Privacidade: ao sair da aba ou da página, o microfone é liberado
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && state.running) {
      stopTuner();
      setStatus('Afinador pausado porque a aba saiu de foco. Toque em Iniciar Afinador para retomar.');
    }
  });

  window.addEventListener('pagehide', function () {
    if (state.running) {
      stopTuner();
    }
  });

  // ---------- Inicialização ----------
  function init() {
    buildVu();
    updateToggleButton();
    resetDisplay();
    if (window.isSecureContext === false) {
      setStatus('Esta página não está em HTTPS: o microfone pode ficar indisponível. Use https://sosseo.com.br/demo/afinador/ ou localhost.', true);
    }
  }

  init();
})();

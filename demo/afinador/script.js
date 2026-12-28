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
  var MIN_FREQ = 55;              // Hz — cobre E2 com folga (corda frouxa, drop D, 7 cordas)
  var MAX_FREQ = 1100;            // Hz — limite superior analisado (acima de C#6)
  var NOISE_GATE_RMS = 0.006;     // noise gate mais baixo: não corta a cauda das graves
  var CLARITY_MIN = 0.72;         // correlação mínima (NSDF) para notas médias/agudas
  var CLARITY_MIN_LOW = 0.60;     // limiar mais tolerante abaixo de LOW_FREQ_CUTOFF
  var LOW_FREQ_CUTOFF = 150;      // Hz — faixa da 5ª (A2 = 110) e da 6ª (E2 = 82,41)
  var HYSTERESIS_CENTS = 30;      // margem para não trocar de corda vizinha por ruído
  var TARGET_STABLE_FRAMES = 2;   // leituras seguidas p/ confirmar troca de corda/nota

  // ---- V.4: rastreio e movimento do ponteiro do VU (calibre por aqui) ----
  // Meta: ponteiro parado em cima da leitura real, acompanhando a tarraxa de
  // forma contínua (sem "congelar"), e sem estourar nos extremos da escala
  // quando vem um pico de palhetada.
  var MEDIAN_WINDOW = 7;          // janela da mediana: rejeita até 3 picos isolados
  var ACQUIRE_FRAMES = 3;         // leituras mínimas após pegar a nota (assenta o ataque)
  var EMA_ALPHA = 0.30;           // suavização EMA dos cents (maior = mais sensível)
  var MAX_STEP_CENTS = 6;         // slew rate: máx. de cents por análise (~170 cents/s)
  var SPIKE_CENTS = 45;           // salto por leitura que exige confirmação (tarraxa real
                                  // gira < ~30 cents/quadro; artefato de oitava salta 80+)
  var SPIKE_CONFIRM_FRAMES = 7;   // leituras seguidas p/ aceitar um salto > SPIKE_CENTS
  var TOLERANCE_CENTS = 3;        // tolerância para considerar "afinada"
  var LOCK_MS = 400;              // tempo contínuo dentro da tolerância para travar
  var UNLOCK_MS = 150;            // tempo fora da tolerância para destravar
  var ANALYSIS_INTERVAL_MS = 35;  // intervalo entre análises de pitch (~28 Hz)
  var SILENCE_KEEP_MS = 1500;     // silêncio (ms) que mantém a última leitura na tela
  var VU_LIMIT_CENTS = 50;        // fundo de escala do VU
  var VU_MAX_ANGLE = 60;          // graus para cada lado do VU
  var BEEP_FREQ = 1320;           // Hz do bipe de confirmação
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
    analyser: null,
    buffer: null,
    rafId: 0,
    lastAnalysis: 0,
    lastValid: 0,
    hasSignal: false,
    freqHistory: [],
    smoothCents: null,
    targetKey: '',
    activeString: -1,
    locked: false,
    inTuneSince: null,
    outSince: null,
    pendingKey: '',
    pendingCount: 0,
    displayCents: 0,
    lastAcceptedCents: null,
    pendingRaw: null,
    pendingRawCount: 0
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

  function median(values) {
    var arr = values.slice().sort(function (a, b) { return a - b; });
    var mid = arr.length >> 1;
    return arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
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

    var radius = 132;
    var tolAngle = centsToAngle(TOLERANCE_CENTS);

    // Trilho de fundo
    vuSvg.appendChild(svgEl('path', {
      d: arcPath(-VU_MAX_ANGLE, VU_MAX_ANGLE, radius),
      fill: 'none',
      stroke: 'rgba(255,255,255,0.10)',
      'stroke-width': 12,
      'stroke-linecap': 'round'
    }));

    // Zonas grave (esquerda) e aguda (direita)
    vuSvg.appendChild(svgEl('path', {
      d: arcPath(-VU_MAX_ANGLE, -tolAngle, radius),
      fill: 'none',
      stroke: 'rgba(255,138,91,0.9)',
      'stroke-width': 8,
      'stroke-linecap': 'butt'
    }));
    vuSvg.appendChild(svgEl('path', {
      d: arcPath(tolAngle, VU_MAX_ANGLE, radius),
      fill: 'none',
      stroke: 'rgba(255,138,91,0.9)',
      'stroke-width': 8,
      'stroke-linecap': 'butt'
    }));

    // Zona afinada (centro, ±3 cents)
    vuSvg.appendChild(svgEl('path', {
      d: arcPath(-tolAngle, tolAngle, radius),
      fill: 'none',
      stroke: '#00ff88',
      'stroke-width': 8,
      'stroke-linecap': 'butt'
    }));

    // Ticks a cada 5 cents e rótulos a cada 25
    var c;
    var angle;
    var major;
    var p1;
    var p2;
    for (c = -VU_LIMIT_CENTS; c <= VU_LIMIT_CENTS; c += 5) {
      angle = centsToAngle(c);
      major = (c % 25) === 0;
      p1 = polar(angle, major ? 110 : 118);
      p2 = polar(angle, 124);
      vuSvg.appendChild(svgEl('line', {
        x1: p1.x.toFixed(2),
        y1: p1.y.toFixed(2),
        x2: p2.x.toFixed(2),
        y2: p2.y.toFixed(2),
        stroke: c === 0 ? '#00ff88' : 'rgba(255,255,255,0.45)',
        'stroke-width': major ? 2.5 : 1.5,
        'stroke-linecap': 'round'
      }));
      if (major) {
        var labelPos = polar(angle, 96);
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
    vuSvg.appendChild(svgText(44, 166, '♭ GRAVE', sideStyle));
    vuSvg.appendChild(svgText(276, 166, 'AGUDO ♯', sideStyle));
  }

  // ---------- Áudio (Web Audio API) ----------
  function ensureContext() {
    if (!state.audioCtx) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      try {
        state.audioCtx = new Ctor();
      } catch (err) {
        return null;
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
  // reduz ~4x o custo, viabilizando 4096 amostras a ~28 análises/s.
  // Retorna { freq, clarity }. freq = 0 quando não há pitch confiável
  // (silêncio abaixo do noise gate, ruído sem periodicidade ou fora da faixa).
  function detectPitch(buf, sampleRate) {
    var size = buf.length;
    var i;
    var rms = 0;
    for (i = 0; i < size; i++) {
      rms += buf[i] * buf[i];
    }
    rms = Math.sqrt(rms / size);
    if (rms < NOISE_GATE_RMS) {
      return { freq: 0, clarity: 0 };
    }

    // Decimação: média de DECIMATION amostras consecutivas
    var factor = DECIMATION;
    if (size % factor !== 0) {
      factor = 1;
    }
    var decSize = size / factor;
    var decRate = sampleRate / factor;
    if (!decimBuf || decimBuf.length < decSize) {
      decimBuf = new Float32Array(decSize);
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

    var maxLag = Math.floor(decRate / MIN_FREQ);
    if (maxLag > (decSize >> 1) - 1) {
      maxLag = (decSize >> 1) - 1;
    }
    var minLag = Math.max(2, Math.floor(decRate / MAX_FREQ));
    var windowSize = decSize - maxLag;
    if (maxLag <= minLag + 2 || windowSize <= minLag) {
      return { freq: 0, clarity: 0 };
    }

    if (!prefixBuf || prefixBuf.length < decSize + 1) {
      prefixBuf = new Float64Array(decSize + 1);
    }
    if (!nsdfBuf || nsdfBuf.length < maxLag + 2) {
      nsdfBuf = new Float32Array(maxLag + 2);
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

    if (bestLag < 0) {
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
        if (curAbs <= bestAbs + HYSTERESIS_CENTS) {
          best = current;
        }
      }
      if (best < 0) best = 0;
      var s = strings[best];
      return { key: 'str-' + best, label: s.label, refFreq: s.freq, stringIndex: best };
    }

    // Modo cromático: nota temperada mais próxima (A4 = 440 Hz)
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

  function clearLock() {
    state.locked = false;
    state.inTuneSince = null;
    state.outSince = null;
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

  // Limpa a leitura da tela mantendo o ponteiro onde está (pausa/decay do som):
  // o próximo toque desliza a partir desta posição em vez de voltar ao centro.
  function clearReading() {
    state.hasSignal = false;
    state.freqHistory = [];
    state.smoothCents = null;
    state.targetKey = '';
    state.pendingKey = '';
    state.pendingCount = 0;
    state.lastAcceptedCents = null;
    state.pendingRaw = null;
    state.pendingRawCount = 0;
    clearLock();
    setActiveString(-1);
    if (noteNameEl) noteNameEl.textContent = '--';
    if (hzEl) hzEl.textContent = '— Hz';
    if (centsEl) centsEl.textContent = '— cents';
    vuEl.setAttribute('aria-valuenow', String(Math.round(state.displayCents)));
  }

  // Reset completo (iniciar/parar/trocar modo): limpa leitura e volta o ponteiro ao centro.
  function resetDisplay() {
    clearReading();
    state.displayCents = 0;
    needleEl.style.setProperty('--angle', '0deg');
    vuEl.setAttribute('aria-valuenow', '0');
  }

  function resetPitchState() {
    state.lastValid = 0;
    resetDisplay();
  }

  // ---------- Laço de análise em tempo real ----------
  function handleAnalysis(now) {
    if (!state.analyser || !state.buffer || !state.audioCtx) return;
    state.analyser.getFloatTimeDomainData(state.buffer);
    var result = detectPitch(state.buffer, state.audioCtx.sampleRate);

    if (!result.freq) {
      // Sem pitch: mantém a última leitura por SILENCE_KEEP_MS; depois limpa os
      // textos mas preserva a posição do ponteiro (não volta ao centro).
      if (state.hasSignal && now - state.lastValid >= SILENCE_KEEP_MS) {
        clearReading();
      }
      return;
    }

    state.lastValid = now;
    state.hasSignal = true;

    var target = resolveTarget(result.freq);
    if (target.key !== state.targetKey) {
      // Um pico transitório (ataque da palhetada, harmônico) não pode trocar o
      // alvo e jogar o ponteiro: exige TARGET_STABLE_FRAMES leituras seguidas.
      if (target.key === state.pendingKey) {
        state.pendingCount += 1;
      } else {
        state.pendingKey = target.key;
        state.pendingCount = 1;
      }
      if (state.pendingCount < TARGET_STABLE_FRAMES) {
        return;
      }
      state.targetKey = target.key;
      state.pendingKey = '';
      state.pendingCount = 0;
      state.freqHistory = [];
      state.smoothCents = null;
      state.lastAcceptedCents = null;
      state.pendingRaw = null;
      state.pendingRawCount = 0;
      clearLock();
      setActiveString(target.stringIndex);
      if (noteNameEl) noteNameEl.textContent = target.label;
    } else if (state.pendingKey !== '') {
      state.pendingKey = '';
      state.pendingCount = 0;
    }

    // Mediana de MEDIAN_WINDOW leituras: um pico isolado/harmônico no ataque
    // some por completo (a mediana só muda quando a maioria das leituras muda).
    state.freqHistory.push(result.freq);
    if (state.freqHistory.length > MEDIAN_WINDOW) {
      state.freqHistory.shift();
    }

    // V.4: só começa a mover o ponteiro depois de ACQUIRE_FRAMES leituras
    // (dá ~100 ms para o ataque da palhetada assentar — sem congelar o ponteiro).
    if (state.lastAcceptedCents === null && state.freqHistory.length < ACQUIRE_FRAMES) {
      return;
    }

    var stableFreq = median(state.freqHistory);
    var rawCents = centsBetween(stableFreq, target.refFreq);

    // V.4: separa "pico/ruído" de "variação real":
    //  - variação contínua (<= SPIKE_CENTS por leitura) é aceita na hora — o
    //    ponteiro acompanha a tarraxa sem esperar o som "parar";
    //  - salto grande (> SPIKE_CENTS) só vale se persistir por
    //    SPIKE_CONFIRM_FRAMES leituras seguidas; enquanto isso o ponteiro
    //    continua seguindo o último valor aceito (não congela: apenas ignora
    //    o pico isolado).
    var targetCents;
    if (state.lastAcceptedCents === null) {
      state.lastAcceptedCents = rawCents;
      targetCents = rawCents;
    } else if (Math.abs(rawCents - state.lastAcceptedCents) <= SPIKE_CENTS) {
      state.lastAcceptedCents = rawCents;
      state.pendingRaw = null;
      state.pendingRawCount = 0;
      targetCents = rawCents;
    } else {
      if (state.pendingRaw !== null &&
          Math.abs(rawCents - state.pendingRaw) <= SPIKE_CENTS) {
        state.pendingRawCount += 1;
      } else {
        state.pendingRaw = rawCents;
        state.pendingRawCount = 1;
      }
      if (state.pendingRawCount >= SPIKE_CONFIRM_FRAMES) {
        state.lastAcceptedCents = rawCents;
        state.pendingRaw = null;
        state.pendingRawCount = 0;
        targetCents = rawCents;
      } else {
        targetCents = state.lastAcceptedCents;
      }
    }

    // Ponteiro parte de onde está (nunca salta para a leitura bruta) e segue o
    // alvo com EMA + slew rate, sempre dentro da escala do VU.
    if (state.smoothCents === null) {
      state.smoothCents = state.displayCents;
    }
    var nextCents = state.smoothCents + (targetCents - state.smoothCents) * EMA_ALPHA;
    var step = nextCents - state.smoothCents;
    if (step > MAX_STEP_CENTS) {
      step = MAX_STEP_CENTS;
    } else if (step < -MAX_STEP_CENTS) {
      step = -MAX_STEP_CENTS;
    }
    state.smoothCents = clampCents(state.smoothCents + step);

    var shownCents = state.smoothCents;
    state.displayCents = shownCents;
    var shownFreq = target.refFreq * Math.pow(2, shownCents / 1200);

    setActiveString(target.stringIndex);
    if (noteNameEl) noteNameEl.textContent = target.label;
    if (hzEl) hzEl.textContent = shownFreq.toFixed(1) + ' Hz';
    if (centsEl) centsEl.textContent = formatCents(shownCents);
    needleEl.style.setProperty('--angle', centsToAngle(shownCents).toFixed(1) + 'deg');
    vuEl.setAttribute('aria-valuenow', String(Math.round(shownCents)));

    updateLock(now, target);
  }

  function startLoop() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
    state.lastAnalysis = 0;
    var tick = function (ts) {
      if (!state.running) return;
      state.rafId = requestAnimationFrame(tick);
      if (ts - state.lastAnalysis < ANALYSIS_INTERVAL_MS) return;
      state.lastAnalysis = ts;
      try {
        handleAnalysis(ts);
      } catch (err) {
        // uma falha pontual de leitura não pode derrubar o afinador
      }
    };
    state.rafId = requestAnimationFrame(tick);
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

    navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1
      },
      video: false
    }).then(function (stream) {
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
      state.analyser = ctx.createAnalyser();
      state.analyser.fftSize = FFT_SIZE;
      state.analyser.smoothingTimeConstant = 0;
      state.source.connect(state.analyser);
      state.buffer = new Float32Array(state.analyser.fftSize);

      state.running = true;
      resetDisplay();
      updateToggleButton();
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
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
    if (state.source) {
      try { state.source.disconnect(); } catch (err) { /* já desconectado */ }
      state.source = null;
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

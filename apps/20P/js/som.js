/* Toca os MIDI originais do 20Q (extraídos do arquivo r1 do JAR) com um
   sintetizador GM em WebAudio: programas, bateria, panorama, pedal e
   reverberação, como no sintetizador do telemóvel.

   Como funciona agora
   -------------------
   Os sons do jogo são "assados" uma única vez: o sintetizador toca cada MIDI
   fora de tempo real (OfflineAudioContext) e o resultado fica num AudioBuffer.
   Durante o jogo só se reproduz esse buffer, o que custa quase nada ao
   processador. Era a síntese em tempo real, com centenas de osciladores e
   filtros vivos ao mesmo tempo, que falhava e soava a arranhão em máquinas
   mais fracas (ou com o fantasma a animar no mesmo processador).
   O assado cria as notas por passos (suspend/resume do contexto offline), por
   isso o grafo tem só as notas ativas e demora uma fracção do que demorava: antes
   a música inteira (milhares de nós) vivia no grafo durante toda a renderização e
   a música de jogo ainda não estava pronta quando era pedida. Quando não estava,
   o jogo recorria à síntese em tempo real, que é a que arranha, e ficava com ela
   até ao fim. Agora espera pelo assado (só recorre ao tempo real se este falhar,
   ou demorar mais de 30 s). O ciclo tem o comprimento do MIDI (fim de pista), sem
   a pausa de 0,25 s que existia entre repetições.

   Desbloqueio do áudio: os navegadores só deixam o áudio arrancar depois de um
   gesto do utilizador. A Som aceita pedidos antes disso (tocar, tocarMusica),
   guarda-os e executa-os no instante exacto do desbloqueio: logo ao abrir, se
   o navegador deixar; senão, no primeiro clique, toque ou tecla em qualquer
   sítio da página.

   Sem arranhões no sintetizador: ataque linear em vez de degrau, filtro que já
   nasce aberto, parciais estridentes atenuados nas notas muito agudas, paragem
   por fade de barramento (nunca cortando envolventes a meio) e limitador final
   no mestre, para o volume alto não saturar. */

const AJUSTES_SOM = {
  /* Nível da bateria (0 desliga-a). */
  bateria: 0.7,
  /* Ataque mínimo de uma nota: abaixo disto o início soa a estalido. */
  ataqueMinimo: 0.006,
  /* Assar os sons em buffers (false = sempre síntese em tempo real). */
  assar: true,
  /* O que se assa logo ao arrancar, por ordem: [som, em ciclo?]. */
  /* A música de jogo (som12) vem antes da do título (som13): quase todos carregam
     em Começar logo no início e é ela que tem de estar pronta. */
  preparar: [['som21', false], ['som12', true], ['som13', true],
             ['som20', false], ['som19', false], ['som22', false]],
  /* Quantos sons se assam ao mesmo tempo. Cada renderização offline corre numa
     thread própria, por isso duas músicas em paralelo aproveitam dois núcleos. */
  assarEmParalelo: 2,
  /* Pausa antes de começar a assar, para a página pintar primeiro (ms). */
  atrasoAssar: 300,
  /* Segundos do fim da repetição anterior que se tocam antes do início de um
     ciclo, para o compressor e as caudas estarem em regime. */
  aquecimento: 6,
  /* Cauda (reverberação e libertação) acrescentada aos efeitos, em segundos. */
  cauda: 3.4,
  /* Se a música pedida ainda estiver a ser assada, espera por ela até tanto (ms)
     antes de recorrer à versão em tempo real. Só deve acontecer numa máquina
     realmente muito lenta: a síntese em tempo real é a que arranha. */
  esperaAssado: 30000,
  /* Ao assar, as notas são criadas "à medida": de cada vez só as do próximo
     passo (segundos), e as vozes que já acabaram saem do grafo. O grafo fica com
     dezenas de nós em vez de milhares, e assar passa a ser muito mais rápido. */
  passoAssar: 1,
  /* Nível do som assado. O ganho de volume máximo era 1,7 e o limitador final (limiar
     de -3 dB, razão 20, sem joelho) atuava a sério com o volume alto, o que soa a
     aspereza. Agora o 1,7 está no próprio som assado e os picos são limitados ao teto
     por um limitador de antecipação suave, feito uma só vez ao assar. Com o volume
     no máximo os picos ficam abaixo do limiar do limitador final, que fica só como
     rede de segurança. */
  ganhoAssado: 1.7,
  tetoAssado: 0.7
};

function bytesDeBase64(b64) {
  const bin = typeof atob === 'function'
    ? atob(b64)
    : Buffer.from(b64, 'base64').toString('binary');
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* Famílias de instrumentos General MIDI. */
function familiaDe(prog) {
  if (prog >= 128) return 'bateria';
  if (prog < 8) return 'piano';
  if (prog < 16) return 'sino';
  if (prog < 24) return 'orgao';
  if (prog < 32) return 'guitarra';
  if (prog < 40) return 'baixo';
  if (prog < 48) return 'cordas';
  if (prog < 56) return 'conjunto';
  if (prog < 64) return 'metais';
  if (prog < 72) return 'sopro';
  if (prog < 80) return 'flauta';
  if (prog < 88) return 'lead';
  if (prog < 96) return 'pad';
  if (prog < 104) return 'fx';
  if (prog < 112) return 'etnico';
  if (prog < 120) return 'percussao';
  return 'efeito';
}

/* Famílias construídas sobre dente-de-serra ou onda quadrada. */
const FAMILIAS_SERRA = ['guitarra', 'baixo', 'cordas', 'conjunto', 'metais', 'sopro', 'lead', 'pad', 'efeito'];

const INSTRUMENTOS = {
  piano: {
    ondas: [{ tipo: 'triangle', mult: 1, det: 0, ganho: 1 }, { tipo: 'sine', mult: 2, det: 0, ganho: 0.32 }],
    ataque: 0.004, decaimento: 0.9, sustain: 0.16, libertar: 0.35,
    corte: 3600, q: 0.6, envCorte: 1500, ganho: 1
  },
  sino: {
    ondas: [{ tipo: 'sine', mult: 1, det: 0, ganho: 1 }, { tipo: 'sine', mult: 2.76, det: 0, ganho: 0.2 }],
    ataque: 0.002, decaimento: 1.1, sustain: 0.02, libertar: 0.7,
    corte: 9000, q: 0.4, envCorte: 0, ganho: 0.8
  },
  orgao: {
    ondas: [{ tipo: 'sine', mult: 1, det: 0, ganho: 0.9 }, { tipo: 'sine', mult: 2, det: 0, ganho: 0.45 },
      { tipo: 'sine', mult: 3, det: 0, ganho: 0.2 }, { tipo: 'sine', mult: 4, det: 0, ganho: 0.1 }],
    ataque: 0.02, decaimento: 0.1, sustain: 0.95, libertar: 0.08,
    corte: 5000, q: 0.3, envCorte: 0, ganho: 0.75
  },
  guitarra: {
    ondas: [{ tipo: 'sawtooth', mult: 1, det: 0, ganho: 1 }],
    ataque: 0.005, decaimento: 0.4, sustain: 0.22, libertar: 0.18,
    corte: 3000, q: 0.8, envCorte: 2400, ganho: 0.7
  },
  baixo: {
    ondas: [{ tipo: 'triangle', mult: 1, det: 0, ganho: 1 }, { tipo: 'sawtooth', mult: 1, det: 4, ganho: 0.28 }],
    ataque: 0.006, decaimento: 0.32, sustain: 0.55, libertar: 0.12,
    corte: 950, q: 0.9, envCorte: 500, ganho: 1.05
  },
  cordas: {
    ondas: [{ tipo: 'sawtooth', mult: 1, det: -7, ganho: 0.55 }, { tipo: 'sawtooth', mult: 1, det: 7, ganho: 0.55 },
      { tipo: 'triangle', mult: 0.5, det: 0, ganho: 0.4 }],
    ataque: 0.16, decaimento: 0.25, sustain: 0.85, libertar: 0.5,
    corte: 2600, q: 0.6, envCorte: 0, vib: [4.6, 4], ganho: 0.6
  },
  conjunto: {
    ondas: [{ tipo: 'sawtooth', mult: 1, det: -11, ganho: 0.5 }, { tipo: 'sawtooth', mult: 1, det: 11, ganho: 0.5 },
      { tipo: 'triangle', mult: 0.5, det: 0, ganho: 0.35 }],
    ataque: 0.11, decaimento: 0.25, sustain: 0.85, libertar: 0.45,
    corte: 2400, q: 0.7, envCorte: 0, vib: [4, 3], ganho: 0.58
  },
  metais: {
    ondas: [{ tipo: 'sawtooth', mult: 1, det: 0, ganho: 0.75 }, { tipo: 'square', mult: 1, det: -5, ganho: 0.3 }],
    ataque: 0.04, decaimento: 0.18, sustain: 0.8, libertar: 0.18,
    corte: 3400, q: 0.8, envCorte: 1800, ganho: 0.72
  },
  sopro: {
    ondas: [{ tipo: 'square', mult: 1, det: 0, ganho: 0.45 }, { tipo: 'sawtooth', mult: 1, det: 3, ganho: 0.35 }],
    ataque: 0.05, decaimento: 0.12, sustain: 0.8, libertar: 0.16,
    corte: 2800, q: 0.9, envCorte: 900, vib: [5, 5], ganho: 0.55
  },
  flauta: {
    ondas: [{ tipo: 'sine', mult: 1, det: 0, ganho: 1 }, { tipo: 'sine', mult: 2, det: 0, ganho: 0.1 }],
    ataque: 0.05, decaimento: 0.1, sustain: 0.9, libertar: 0.18,
    corte: 7000, q: 0.4, envCorte: 0, vib: [5.4, 6], ruido: 0.03, ganho: 0.85
  },
  lead: {
    ondas: [{ tipo: 'sawtooth', mult: 1, det: 0, ganho: 0.72 }, { tipo: 'square', mult: 1, det: 8, ganho: 0.28 },
      { tipo: 'sawtooth', mult: 2, det: -5, ganho: 0.09 }],
    ataque: 0.008, decaimento: 0.1, sustain: 0.78, libertar: 0.14,
    corte: 4300, q: 0.7, envCorte: 1600, vib: [5.2, 6], ganho: 0.6
  },
  pad: {
    ondas: [{ tipo: 'sawtooth', mult: 1, det: -9, ganho: 0.42 }, { tipo: 'sawtooth', mult: 1, det: 9, ganho: 0.42 },
      { tipo: 'triangle', mult: 0.5, det: 3, ganho: 0.38 }, { tipo: 'sine', mult: 2, det: 0, ganho: 0.1 }],
    ataque: 0.48, decaimento: 0.3, sustain: 0.8, libertar: 1.05,
    corte: 1500, q: 0.8, envCorte: 500, vib: [3.2, 3], ganho: 0.48
  },
  fx: {
    ondas: [{ tipo: 'sine', mult: 1, det: 0, ganho: 0.6 }, { tipo: 'sine', mult: 1.5, det: 8, ganho: 0.28 },
      { tipo: 'triangle', mult: 0.5, det: 0, ganho: 0.3 }],
    ataque: 0.3, decaimento: 0.4, sustain: 0.7, libertar: 1.2,
    corte: 3200, q: 0.6, envCorte: 0, ruido: 0.05, ganho: 0.48
  },
  etnico: {
    ondas: [{ tipo: 'triangle', mult: 1, det: 0, ganho: 1 }, { tipo: 'sawtooth', mult: 2, det: 0, ganho: 0.14 }],
    ataque: 0.004, decaimento: 0.5, sustain: 0.1, libertar: 0.3,
    corte: 3800, q: 0.6, envCorte: 900, ganho: 0.8
  },
  percussao: {
    ondas: [{ tipo: 'sine', mult: 1, det: 0, ganho: 1 }, { tipo: 'sine', mult: 3, det: 0, ganho: 0.16 }],
    ataque: 0.002, decaimento: 0.7, sustain: 0.02, libertar: 0.4,
    corte: 6000, q: 0.4, envCorte: 0, ganho: 0.9
  },
  efeito: {
    ondas: [{ tipo: 'sawtooth', mult: 1, det: 0, ganho: 0.4 }],
    ataque: 0.05, decaimento: 0.3, sustain: 0.4, libertar: 0.8,
    corte: 2400, q: 0.7, envCorte: 800, ruido: 0.2, ganho: 0.5
  }
};

function bufferRuido(ctx) {
  const n = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function impulso(ctx, segundos) {
  const n = Math.floor(ctx.sampleRate * segundos);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let filtro = 0;
    for (let i = 0; i < n; i++) {
      const env = Math.pow(1 - i / n, 2.6);
      filtro = filtro * 0.74 + (Math.random() * 2 - 1) * 0.26;
      d[i] = filtro * env * 0.6;
    }
  }
  return buf;
}

function ganhoDeVolume(v) {
  return Math.pow(Math.max(0, Math.min(1, v)), 1.5);
}

/* Parciais acima de ~5 kHz soam a guincho e desaparecem por completo aos
   12 kHz (também protege contra aliasing perto de Nyquist). */
function atenuarParcial(hz) {
  if (hz <= 5000) return 1;
  if (hz >= 12000) return 0;
  return 0.5 * (1 + Math.cos(Math.PI * (hz - 5000) / 7000));
}

/* O ouvido é muito sensível entre 2 e 5 kHz: as notas muito agudas, com o
   mesmo nível, parecem mais fortes e mais ásperas. Baixa-as um pouco. */
function compensarAgudos(hz) {
  return hz <= 2000 ? 1 : 1 / (1 + (hz - 2000) / 3500);
}

/* Núcleo do som (é o que se "assa"): entrada -> compressor -> destino, com a
   reverberação a sair da entrada e a regressar ao compressor. */
/* Aplica `ganho` ao buffer e limita os picos a `teto` com um limitador de
   antecipação sem degraus: o ganho desce antes do pico (rampa de ~4 ms), mantém-se
   30 ms e volta suavemente. Em ciclo trata o buffer como circular, para o fim
   continuar a ligar ao início sem salto. */
function limitarBuffer(buffer, ganho, teto, ciclo) {
  const n = buffer.length;
  const L = buffer.getChannelData(0);
  const R = buffer.getChannelData(1);
  const h = Math.max(1, Math.round(buffer.sampleRate * 0.002));
  const b = 2 * h;
  const a = Math.round(buffer.sampleRate * 0.03) + h;
  const pad = a + b + h + 2;
  const m = n + 2 * pad;
  const indice = function (i) {
    let k = i - pad;
    if (ciclo) { k %= n; if (k < 0) k += n; } else k = k < 0 ? 0 : (k >= n ? n - 1 : k);
    return k;
  };
  const g = new Float32Array(m);
  let limita = false;
  for (let i = 0; i < m; i++) {
    const k = indice(i);
    const p = Math.max(Math.abs(L[k]), Math.abs(R[k])) * ganho;
    if (p > teto) { g[i] = teto / p; limita = true; } else g[i] = 1;
  }
  let gs = null;
  if (limita) {
    /* mínimo deslizante em [i-a, i+b] (fila monótona) e depois média móvel de 2h+1 */
    const gm = new Float32Array(m);
    const fila = new Int32Array(m);
    let cab = 0;
    let fim = 0;
    let prox = 0;
    for (let i = 0; i < m; i++) {
      const alvo = Math.min(m - 1, i + b);
      while (prox <= alvo) {
        while (fim > cab && g[fila[fim - 1]] >= g[prox]) fim--;
        fila[fim++] = prox;
        prox++;
      }
      while (fila[cab] < i - a) cab++;
      gm[i] = g[fila[cab]];
    }
    const soma = new Float64Array(m + 1);
    for (let i = 0; i < m; i++) soma[i + 1] = soma[i] + gm[i];
    gs = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      const lo = Math.max(0, i - h);
      const hi = Math.min(m, i + h + 1);
      gs[i] = (soma[hi] - soma[lo]) / (hi - lo);
    }
  }
  for (let k = 0; k < n; k++) {
    const f = ganho * (gs ? gs[k + pad] : 1);
    L[k] *= f;
    R[k] *= f;
  }
}

function criarNucleo(ctx, destino) {
  const entrada = ctx.createGain();
  entrada.gain.value = 1;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -15;
  compressor.knee.value = 14;
  compressor.ratio.value = 5;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.22;

  const reverb = ctx.createConvolver();
  reverb.buffer = impulso(ctx, 1.9);
  const envio = ctx.createGain();
  envio.gain.value = 0.15;
  const retorno = ctx.createGain();
  retorno.gain.value = 1;

  entrada.connect(compressor);
  entrada.connect(envio);
  envio.connect(reverb);
  reverb.connect(retorno);
  retorno.connect(compressor);
  compressor.connect(destino);

  return { entrada: entrada, ruido: bufferRuido(ctx) };
}

/* Cadeia de saída em directo:
   [síntese em tempo real] -> núcleo -> mestre -> limitador -> destino
   [buffers assados] -----------------> mestre
   O limitador final impede que o volume alto sature e arranhe; o ajuste
   compensa o ganho de compensação que o limitador acrescenta. */
function criarCadeia(ctx, volume) {
  const mestre = ctx.createGain();
  mestre.gain.value = volume;

  const limitador = ctx.createDynamicsCompressor();
  limitador.threshold.value = -3;
  limitador.knee.value = 0;
  limitador.ratio.value = 20;
  limitador.attack.value = 0.002;
  limitador.release.value = 0.12;

  const ajuste = ctx.createGain();
  ajuste.gain.value = 0.82;

  mestre.connect(limitador);
  limitador.connect(ajuste);
  ajuste.connect(ctx.destination);

  /* O som assado já traz o ganho de AJUSTES_SOM.ganhoAssado e liga direto ao mestre;
     o que é sintetizado ao vivo passa por aqui e recebe o mesmo ganho. */
  const compensa = ctx.createGain();
  compensa.gain.value = AJUSTES_SOM.ganhoAssado;
  compensa.connect(mestre);
  const nucleo = criarNucleo(ctx, compensa);
  return { entrada: nucleo.entrada, mestre: mestre, ruido: nucleo.ruido };
}

function panorama(ctx, valor) {
  if (typeof ctx.createStereoPanner !== 'function') return null;
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, (valor - 64) / 64));
  return p;
}

/* Desliga do grafo os nós de uma voz já terminada. Sem isto, cada nota
   deixava filtros, ganhos e panoramas ligados para sempre, até o grafo
   ficar tão grande que o áudio passava a falhar. */
function limparVoz(voz) {
  if (!voz || voz.limpo) return;
  voz.limpo = true;
  try { voz.ganho.disconnect(); } catch (e) { /* já desligado */ }
  if (voz.filtro) { try { voz.filtro.disconnect(); } catch (e) { /* já */ } }
  if (voz.filtro2) { try { voz.filtro2.disconnect(); } catch (e) { /* já */ } }
  if (voz.panner) { try { voz.panner.disconnect(); } catch (e) { /* já */ } }
}

/* Pára de imediato todas as fontes de uma voz. Só se usa depois de o
   barramento já estar em silêncio, por isso não se ouve. */
function pararFontes(voz) {
  for (let i = 0; i < voz.osciladores.length; i++) {
    try { voz.osciladores[i].stop(); } catch (e) { /* já parada */ }
  }
  limparVoz(voz);
}

function vigiarFontes(voz) {
  voz.fontes = 0;
  voz.limpo = false;
  voz.registar = function (origem) {
    voz.fontes++;
    origem.onended = function () {
      voz.fontes--;
      if (voz.fontes <= 0) limparVoz(voz);
    };
    return origem;
  };
  return voz;
}

function tocarNota(ctx, destino, nota, quando, ruido, escala) {
  const familia = familiaDe(nota.prog);
  if (familia === 'bateria') return tocarBateria(ctx, destino, nota, quando, ruido, escala);

  const ins = INSTRUMENTOS[familia] || INSTRUMENTOS.piano;
  const t0 = Math.max(quando, ctx.currentTime + 0.002);
  const dur = Math.max(0.05, nota.d);
  const fim = t0 + dur;
  const vel = Math.max(0.05, Math.min(1, nota.v));
  const hz = 440 * Math.pow(2, (nota.n - 69) / 12) * Math.pow(2, (nota.bend || 0) / 8192 * (2 / 12));
  const nivel = 0.26 * vel * (ins.ganho || 1) * (nota.vol == null ? 1 : nota.vol) * (escala || 1) * compensarAgudos(hz);

  const ganho = ctx.createGain();
  ganho.gain.value = 0;

  const filtro = ctx.createBiquadFilter();
  filtro.type = 'lowpass';
  filtro.Q.value = ins.q;
  const corte = Math.min(18000, ins.corte * (0.6 + 0.4 * vel));

  /* Fora de tempo real (sons assados) as vozes de dente-de-serra/quadrada ganham
     um segundo filtro em série: 24 dB por oitava em vez de 12, o que tira o
     zumbido áspero dos harmónicos agudos sem escurecer o resto. */
  const dobrar = typeof ctx.startRendering === 'function' && FAMILIAS_SERRA.indexOf(familia) >= 0;
  const filtro2 = dobrar ? ctx.createBiquadFilter() : null;
  if (filtro2) {
    filtro2.type = 'lowpass';
    filtro2.Q.value = 0.55;
  }

  /* O filtro nasce já na posição mais aberta e fecha depois: um salto de
     frequência a meio do ataque (como antes) dava um estalido. */
  const alvosCorte = filtro2 ? [filtro.frequency, filtro2.frequency] : [filtro.frequency];
  for (let i = 0; i < alvosCorte.length; i++) {
    if (ins.envCorte) {
      alvosCorte[i].setValueAtTime(Math.min(18000, corte + ins.envCorte), t0);
      alvosCorte[i].exponentialRampToValueAtTime(Math.max(220, corte * 0.7), t0 + Math.min(0.5, Math.max(0.12, dur * 0.5)));
    } else {
      alvosCorte[i].setValueAtTime(corte, t0);
    }
  }

  const panner = panorama(ctx, nota.pan);
  const saida = panner || destino;
  if (filtro2) {
    filtro.connect(filtro2);
    filtro2.connect(ganho);
  } else {
    filtro.connect(ganho);
  }
  ganho.connect(saida);
  if (panner) panner.connect(destino);

  /* Envolvente: ataque LINEAR a partir do zero (o ataque exponencial a partir
     de 0,0001 em 2-4 ms era, na prática, um degrau), decaimento exponencial,
     sustain e libertação. Cada troço começa onde o anterior acabou, sem saltos. */
  const ataque = Math.min(Math.max(ins.ataque, AJUSTES_SOM.ataqueMinimo), Math.max(AJUSTES_SOM.ataqueMinimo, dur * 0.35));
  const decai = Math.max(0.005, Math.min(ins.decaimento, Math.max(0.01, dur - ataque - 0.015)));
  const pico = Math.max(0.0004, nivel);
  const nivelSus = Math.max(0.0003, nivel * ins.sustain);

  ganho.gain.setValueAtTime(0, t0);
  ganho.gain.linearRampToValueAtTime(pico, t0 + ataque);
  ganho.gain.exponentialRampToValueAtTime(nivelSus, t0 + ataque + decai);
  ganho.gain.setValueAtTime(nivelSus, fim);
  ganho.gain.exponentialRampToValueAtTime(0.0001, fim + ins.libertar);

  const osciladores = [];
  const voz = vigiarFontes({ ganho: ganho, filtro: filtro, filtro2: filtro2, panner: panner, osciladores: osciladores });
  const fimFonte = fim + ins.libertar + 0.05;
  voz.fimTotal = fimFonte;

  for (let i = 0; i < ins.ondas.length; i++) {
    const w = ins.ondas[i];
    const f = hz * w.mult;
    const peso = i === 0 ? 1 : atenuarParcial(f);
    if (peso < 0.003) continue;
    const osc = ctx.createOscillator();
    osc.type = w.tipo;
    osc.frequency.value = Math.min(f, ctx.sampleRate * 0.45);
    osc.detune.value = w.det;
    const g = ctx.createGain();
    g.gain.value = w.ganho * peso;
    osc.connect(g);
    g.connect(filtro);
    voz.registar(osc);
    osc.start(t0);
    osc.stop(fimFonte);
    osciladores.push(osc);
  }

  if (ins.vib) {
    const lfo = ctx.createOscillator();
    const prof = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = ins.vib[0];
    prof.gain.value = ins.vib[1];
    lfo.connect(prof);
    const alvos = osciladores.slice();
    for (let i = 0; i < alvos.length; i++) prof.connect(alvos[i].detune);
    voz.registar(lfo);
    lfo.start(t0 + Math.min(0.25, dur * 0.4));
    lfo.stop(fimFonte);
    osciladores.push(lfo);
  }

  if (ins.ruido && ruido) {
    const ruidoFonte = ctx.createBufferSource();
    ruidoFonte.buffer = ruido;
    ruidoFonte.loop = true;
    const g = ctx.createGain();
    g.gain.value = ins.ruido * 0.5;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1800;
    hp.Q.value = 0.6;
    ruidoFonte.connect(hp);
    hp.connect(g);
    g.connect(filtro);
    voz.registar(ruidoFonte);
    /* Começar num ponto aleatório do ruído evita que todas as notas arranquem
       com exactamente as mesmas amostras. */
    ruidoFonte.start(t0, Math.random() * 1.5);
    ruidoFonte.stop(fimFonte);
    osciladores.push(ruidoFonte);
  }

  return voz;
}

function tocarBateria(ctx, destino, nota, quando, ruido, escala) {
  const t0 = Math.max(quando, ctx.currentTime + 0.002);
  const vel = Math.max(0.05, Math.min(1, nota.v)) * (nota.vol == null ? 1 : nota.vol) * (escala || 1);
  const n = nota.n;
  /* Antes este ganho ficava em 0,0001 e nunca subia: a bateria estava muda. */
  const ganho = ctx.createGain();
  ganho.gain.value = 1;
  const panner = panorama(ctx, nota.pan);
  if (panner) { ganho.connect(panner); panner.connect(destino); } else ganho.connect(destino);

  const osciladores = [];
  const nivel = 0.24 * vel * AJUSTES_SOM.bateria;
  const voz = vigiarFontes({ ganho: ganho, panner: panner, osciladores: osciladores });
  voz.fimTotal = t0 + 1.2;   /* a peça mais longa dura 0,9 s */

  /* Envolvente de uma peça de bateria: ataque de 1,5 ms (sem degrau) e
     queda exponencial até ao fim. */
  function envolvente(g, ampl, inicio, dur) {
    const pico = Math.max(0.0004, nivel * ampl);
    g.gain.setValueAtTime(0, inicio);
    g.gain.linearRampToValueAtTime(pico, inicio + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, inicio + dur);
  }

  function ruidoCurto(tipo, hz, q, dur, ampl, atraso) {
    const inicio = t0 + (atraso || 0);
    const ruidoFonte = ctx.createBufferSource();
    ruidoFonte.buffer = ruido;
    ruidoFonte.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = tipo;
    f.frequency.value = hz;
    f.Q.value = q;
    const g = ctx.createGain();
    envolvente(g, ampl, inicio, dur);
    ruidoFonte.connect(f);
    if (tipo === 'highpass') {
      /* Pratos e chimbal: sem o silvo acima de 12 kHz, que só dá aspereza. */
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 12000;
      lp.Q.value = 0.5;
      f.connect(lp); lp.connect(g);
    } else {
      f.connect(g);
    }
    g.connect(ganho);
    voz.registar(ruidoFonte);
    ruidoFonte.start(inicio, Math.random() * 1.5);
    ruidoFonte.stop(inicio + dur + 0.02);
    osciladores.push(ruidoFonte);
  }

  function corpo(hzInicial, hzFinal, dur, ampl, tipo) {
    const osc = ctx.createOscillator();
    osc.type = tipo || 'sine';
    osc.frequency.setValueAtTime(hzInicial, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, hzFinal), t0 + dur);
    const g = ctx.createGain();
    envolvente(g, ampl, t0, dur);
    osc.connect(g); g.connect(ganho);
    voz.registar(osc);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
    osciladores.push(osc);
  }

  switch (n) {
    case 35: case 36:
      corpo(145, 48, 0.3, 1.5);
      corpo(80, 42, 0.12, 0.6, 'triangle');
      break;
    case 38: case 40:
      ruidoCurto('bandpass', 2000, 0.8, 0.19, 0.85);
      corpo(210, 150, 0.11, 0.45, 'triangle');
      break;
    case 39:
      for (let i = 0; i < 3; i++) ruidoCurto('bandpass', 1500, 1.4, 0.09, 0.5, i * 0.012);
      ruidoCurto('bandpass', 1200, 0.6, 0.26, 0.35);
      break;
    case 42: case 44:
      ruidoCurto('highpass', 8000, 0.7, 0.05, 0.3);
      break;
    case 46:
      ruidoCurto('highpass', 7000, 0.6, 0.3, 0.28);
      break;
    case 49: case 52: case 55: case 57:
      ruidoCurto('highpass', 3800, 0.5, 0.9, 0.4);
      break;
    case 51: case 53: case 59:
      ruidoCurto('bandpass', 6800, 0.9, 0.4, 0.22);
      corpo(3100, 2900, 0.2, 0.09, 'triangle');
      break;
    case 41: case 43:
      corpo(150, 70, 0.3, 0.9);
      break;
    case 45: case 47:
      corpo(220, 95, 0.3, 0.85);
      break;
    case 48: case 50:
      corpo(320, 120, 0.28, 0.8);
      break;
    case 37:
      ruidoCurto('bandpass', 3200, 1.6, 0.06, 0.5);
      break;
    case 56: {
      const a = ctx.createOscillator();
      const b = ctx.createOscillator();
      a.type = 'square'; b.type = 'square';
      a.frequency.value = 545; b.frequency.value = 810;
      const g = ctx.createGain();
      envolvente(g, 0.35, t0, 0.25);
      a.connect(g); b.connect(g); g.connect(ganho);
      voz.registar(a); voz.registar(b);
      a.start(t0); b.start(t0); a.stop(t0 + 0.27); b.stop(t0 + 0.27);
      osciladores.push(a, b);
      break;
    }
    default:
      ruidoCurto('bandpass', 2600, 0.8, 0.12, 0.4);
      corpo(330, 150, 0.12, 0.35);
  }

  return voz;
}

class Reproducao {
  constructor(dono, partitura, opcoes) {
    this.dono = dono;
    this.ctx = dono.ctx;
    /* Barramento próprio: todas as vozes desta reprodução passam por aqui, e
       parar é só baixar este ganho (fade) — nunca se mexe nas envolventes das
       notas, que era o que fazia saltar o volume e arranhar. */
    this.barramento = this.ctx.createGain();
    this.barramento.gain.value = 1;
    this.barramento.connect(dono.entrada);
    this.destino = this.barramento;
    this.ruido = dono.ruido;
    this.notas = partitura.notas;
    this.duracao = Math.max(0.3, partitura.duracao);
    this.loop = !!(opcoes && opcoes.loop);
    this.escala = (opcoes && opcoes.escala) || 1;
    this.vozes = [];
    this.timer = null;
    this.parado = false;
    this.base = 0;
    this.iteracao = 0;
    this.indice = 0;
    this.fimAgendado = false;
  }

  comecar(atraso) {
    this.base = this.ctx.currentTime + (atraso || 0.06);
    /* Olhadela larga: o temporizador pode atrasar-se (aba em segundo plano,
       pico de trabalho) sem deixar buracos na música. */
    this.olhadela = 2.5;
    this.passar();
    this.timer = setInterval(() => this.passar(), 200);
  }

  passar() {
    if (this.parado) return;
    const agora = this.ctx.currentTime;
    const horizonte = agora + this.olhadela;
    /* Esquece as vozes que já terminaram (em vez de cortar a lista às cegas,
       o que deixava vozes vivas sem dono). */
    if (this.vozes.length > 48) this.vozes = this.vozes.filter(function (v) { return !v.limpo; });
    let guarda = 0;
    while (guarda++ < 400) {
      const inicio = this.base + this.iteracao * this.duracao;
      if (inicio > horizonte) break;
      /* O temporizador ficou para trás (aba escondida, bloqueio do sistema):
         esta repetição já passou, salta-se inteira em vez de a tocar toda
         de rajada, toda em cima do "agora". */
      if (inicio + this.duracao < agora - 0.05) {
        if (!this.loop) {
          this.fimAgendado = true;
          break;
        }
        this.iteracao++;
        this.indice = 0;
        continue;
      }
      while (this.indice < this.notas.length) {
        const nota = this.notas[this.indice];
        const quando = inicio + nota.t;
        if (quando > horizonte) break;
        this.indice++;
        /* Notas que já deviam ter soado ficam de fora: nunca empilhar. */
        if (quando < agora - 0.25) continue;
        const voz = tocarNota(this.ctx, this.destino, nota, quando, this.ruido, this.escala);
        if (voz) this.vozes.push(voz);
      }
      if (this.indice < this.notas.length) break;
      if (!this.loop) {
        this.fimAgendado = true;
        break;
      }
      this.iteracao++;
      this.indice = 0;
    }
    if (this.fimAgendado && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  parar() {
    if (this.parado) return;
    this.parado = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    const barramento = this.barramento;
    const vozes = this.vozes;
    this.vozes = [];
    /* Fade suave (constante de tempo de 20 ms: -70 dB em ~150 ms). O ganho do
       barramento nunca teve automação antes, por isso não há saltos. */
    try { barramento.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02); } catch (e) { /* ctx fechado */ }
    /* Só depois do fade se param as fontes e se desliga o barramento. */
    setTimeout(function () {
      for (let i = 0; i < vozes.length; i++) pararFontes(vozes[i]);
      try { barramento.disconnect(); } catch (e) { /* já desligado */ }
    }, 320);
  }
}

/* Reprodução de um som já assado: uma única fonte de buffer, a custo quase zero
   para o processador. Tem a mesma interface de Reproducao (comecar, parar). */
class ReproducaoBuffer {
  constructor(dono, buffer, opcoes) {
    this.ctx = dono.ctx;
    this.loop = !!(opcoes && opcoes.loop);
    this.parado = false;
    this.vozes = [];
    /* fonte -> entrada (fade de entrada) -> barramento (fade de saída) -> mestre.
       Dois ganhos separados: assim parar durante o fade de entrada não choca
       com as rampas já agendadas. */
    this.entrada = this.ctx.createGain();
    this.entrada.gain.value = 0;
    this.barramento = this.ctx.createGain();
    this.barramento.gain.value = 1;
    this.fonte = this.ctx.createBufferSource();
    this.fonte.buffer = buffer;
    this.fonte.loop = this.loop;
    this.fonte.connect(this.entrada);
    this.entrada.connect(this.barramento);
    this.barramento.connect(dono.mestre);
  }

  comecar(atraso) {
    const t0 = this.ctx.currentTime + (atraso || 0.04);
    /* O início de um ciclo é um ponto qualquer do regime estacionário (com as
       caudas da repetição anterior ainda a soar): entra com uma rampa curta. */
    const rampa = this.loop ? 0.03 : 0.004;
    this.entrada.gain.setValueAtTime(0, t0);
    this.entrada.gain.linearRampToValueAtTime(1, t0 + rampa);
    this.fonte.onended = () => this.libertar();
    this.fonte.start(t0);
  }

  libertar() {
    try { this.fonte.disconnect(); } catch (e) { /* já */ }
    try { this.entrada.disconnect(); } catch (e) { /* já */ }
    try { this.barramento.disconnect(); } catch (e) { /* já */ }
  }

  parar() {
    if (this.parado) return;
    this.parado = true;
    try { this.barramento.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02); } catch (e) { /* ctx fechado */ }
    setTimeout(() => {
      try { this.fonte.stop(); } catch (e) { /* já parada */ }
      this.libertar();
    }, 320);
  }
}

class Som {
  constructor() {
    this.ctx = null;
    this.entrada = null;
    this.ruido = null;
    this.mestre = null;
    this.volume = 0.7;
    this.ativo = true;
    this.cache = {};
    this.musica = null;
    this.musicaPendente = null;
    this.musicaAoDesligar = null;
    this.reproducaoMusica = null;
    this.pedidoMusica = null;
    this.efeitos = [];
    this.efeitosPendentes = [];
    this.temporizadorMusica = null;
    this.pedidoMusicaEm = 0;
    this.gestoRecebido = false;
    this.escutas = null;
    this.aoDesbloquear = null;

    /* sons assados */
    this.buffers = {};
    this.promessas = {};
    this.falhou = {};
    this.fila = [];
    this.assandoN = 0;
    this.preparacaoAgendada = false;

    if (typeof window !== 'undefined' && typeof document !== 'undefined') this.armarDesbloqueio();
  }

  iniciar() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return false;
      try {
        /* "balanced": tampão médio. Como o grosso do som é um buffer assado, já
           não é preciso o tampão enorme de "playback" (que atrasava os efeitos). */
        this.ctx = new C({ latencyHint: 'balanced' });
      } catch (e) {
        this.ctx = new C();
      }
      const cadeia = criarCadeia(this.ctx, ganhoDeVolume(this.volume));
      this.entrada = cadeia.entrada;
      this.mestre = cadeia.mestre;
      this.ruido = cadeia.ruido;
      this.ctx.onstatechange = () => this.aoMudarEstado();
      this.agendarPreparacao();
    }
    if (this.ativo && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')) {
      const p = this.ctx.resume();
      if (p && p.then) {
        p.then(() => this.aoMudarEstado(), function () { /* falta gesto do utilizador */ });
      }
    }
    return this.ctx.state === 'running';
  }

  /* true quando o navegador já deixa sair som. */
  desbloqueado() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /* O áudio ficou desbloqueado: deixa de escutar gestos e executa o que estava
     à espera (efeitos e música pedidos antes do desbloqueio). */
  aoMudarEstado() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.desarmarDesbloqueio();
    if (this.aoDesbloquear) {
      const f = this.aoDesbloquear;
      this.aoDesbloquear = null;
      try { f(); } catch (e) { /* o chamador que trate */ }
    }
    const efeitos = this.efeitosPendentes;
    this.efeitosPendentes = [];
    for (let i = 0; i < efeitos.length; i++) this.tocarEfeitoAgora(efeitos[i].nome, efeitos[i].escala);
    const pedido = this.musicaPendente;
    this.musicaPendente = null;
    if (pedido && this.ativo && this.musica === pedido.nome) {
      this.arrancarMusica(pedido.nome, pedido.atrasoMs);
    }
  }

  /* Qualquer gesto, em qualquer sítio da página, desbloqueia o áudio. Em fase
     de captura, para correr antes dos tratadores da própria página. */
  armarDesbloqueio() {
    if (this.escutas) return;
    const eventos = ['pointerdown', 'pointerup', 'mousedown', 'touchend', 'keydown', 'click'];
    const tratador = () => {
      this.gestoRecebido = true;
      if (this.ativo) this.iniciar();
    };
    for (let i = 0; i < eventos.length; i++) {
      document.addEventListener(eventos[i], tratador, { capture: true, passive: true });
    }
    this.escutas = { eventos: eventos, tratador: tratador };
    /* Se o sistema interromper o áudio (chamada, separador em segundo plano),
       tenta retomá-lo quando a página volta a ficar visível. */
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.ativo && this.ctx && this.ctx.state !== 'running') {
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(function () { /* sem gesto */ });
      }
    });
  }

  desarmarDesbloqueio() {
    if (!this.escutas) return;
    const e = this.escutas;
    this.escutas = null;
    for (let i = 0; i < e.eventos.length; i++) {
      document.removeEventListener(e.eventos[i], e.tratador, { capture: true });
    }
  }

  definirVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.mestre) {
      const alvo = ganhoDeVolume(this.volume);
      this.mestre.gain.setTargetAtTime(alvo, this.ctx.currentTime, 0.05);
    }
  }

  ligar(estado) {
    this.ativo = estado;
    if (!estado) {
      /* Guarda a faixa em curso (ou à espera de desbloqueio) para a retomar
         quando o som voltar. */
      this.musicaAoDesligar = this.musica;
      this.pararTudo();
      /* Suspende só depois do fade de saída, para não cortar a seco. */
      if (this.ctx) {
        setTimeout(() => {
          if (!this.ativo && this.ctx) {
            const p = this.ctx.suspend();
            if (p && p.catch) p.catch(function () { /* já suspenso */ });
          }
        }, 350);
      }
    } else {
      this.iniciar();
      const retomar = this.musicaAoDesligar;
      this.musicaAoDesligar = null;
      if (retomar) this.tocarMusica(retomar);
    }
  }

  pararEfeitos() {
    this.efeitosPendentes = [];
    for (let i = 0; i < this.efeitos.length; i++) this.efeitos[i].parar();
    this.efeitos = [];
  }

  notas(nome) {
    if (!SONS[nome]) return { notas: [], duracao: 0 };
    if (!this.cache[nome]) this.cache[nome] = lerMidi(bytesDeBase64(SONS[nome]));
    return this.cache[nome];
  }

  /* ---------- sons assados ---------- */

  podeAssar(chave) {
    if (!AJUSTES_SOM.assar || typeof window === 'undefined' || !this.ctx) return false;
    if (chave && this.falhou[chave]) return false;
    return !!(window.OfflineAudioContext || window.webkitOfflineAudioContext);
  }

  agendarPreparacao() {
    if (this.preparacaoAgendada || !AJUSTES_SOM.assar) return;
    this.preparacaoAgendada = true;
    setTimeout(() => {
      const lista = AJUSTES_SOM.preparar;
      for (let i = 0; i < lista.length; i++) this.preparar(lista[i][0], lista[i][1], false);
    }, AJUSTES_SOM.atrasoAssar);
  }

  /* Devolve uma promessa com o AudioBuffer assado (ou null se não for
     possível). Assa um som de cada vez, para não pesar no arranque. */
  preparar(nome, ciclo, urgente) {
    const chave = nome + (ciclo ? ':loop' : ':fx');
    if (this.buffers[chave]) return Promise.resolve(this.buffers[chave]);
    if (this.promessas[chave]) {
      if (urgente) this.priorizar(chave);
      return this.promessas[chave];
    }
    if (!SONS[nome] || !this.podeAssar(chave)) return Promise.resolve(null);
    const p = new Promise((resolve) => {
      const item = { chave: chave, nome: nome, ciclo: !!ciclo, resolve: resolve };
      if (urgente) this.fila.unshift(item); else this.fila.push(item);
    });
    this.promessas[chave] = p;
    this.correrFila();
    return p;
  }

  priorizar(chave) {
    for (let i = 0; i < this.fila.length; i++) {
      if (this.fila[i].chave === chave) {
        const item = this.fila.splice(i, 1)[0];
        this.fila.unshift(item);
        return;
      }
    }
  }

  correrFila() {
    while (this.assandoN < AJUSTES_SOM.assarEmParalelo && this.fila.length) {
      this.assarItem(this.fila.shift());
    }
  }
  assarItem(item) {
    this.assandoN++;
    const inicio = Date.now();
    const terminar = (buffer) => {
      if (typeof console !== 'undefined') {
        console.info('[som] ' + item.chave + (buffer ? ': assado em ' + ((Date.now() - inicio) / 1000).toFixed(1) + ' s' : ': NÃO foi possível assar (vai usar tempo real)'));
      }
      if (buffer) this.buffers[item.chave] = buffer;
      else this.falhou[item.chave] = true;
      this.assandoN--;
      item.resolve(buffer || null);
      setTimeout(() => this.correrFila(), 0);
    };
    /* Primeiro por passos (suspend/resume); se isso falhar, tudo de uma vez. */
    const tentar = (incremental) => {
      try {
        this.assar(item.nome, item.ciclo, incremental).then(terminar, function () {
          if (incremental) tentar(false); else terminar(null);
        });
      } catch (e) {
        if (incremental) tentar(false); else terminar(null);
      }
    };
    tentar(true);
  }
  /* Toca o MIDI inteiro fora de tempo real e devolve o buffer.
     Em ciclo, renderiza antes do início os últimos segundos da repetição
     anterior (e as notas que ainda soam), para que o ponto de arranque do ciclo
     já tenha o compressor e as caudas em regime: o fim liga ao início sem salto.
     Num efeito acrescenta-se a cauda da reverberação e da libertação.
     As notas são criadas por passos, com o contexto suspenso (suspend/resume): só
     existem no grafo as que estão a soar ou prestes a soar. */
  assar(nome, ciclo, incremental) {
    return new Promise((resolve, reject) => {
      const C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const partitura = this.notas(nome);
      if (!C || !partitura.notas.length) { reject(new Error('nada para assar')); return; }
      const taxa = this.ctx.sampleRate;
      const dur = partitura.duracao;
      const escala = ciclo ? 0.82 : 1;
      const aquec = ciclo ? Math.min(dur, AJUSTES_SOM.aquecimento) : 0;
      const total = aquec + dur + (ciclo ? 0 : AJUSTES_SOM.cauda);
      const off = new C(2, Math.ceil(total * taxa), taxa);
      const nucleo = criarNucleo(off, off.destination);
      const tarefas = [];
      if (ciclo) {
        for (let i = 0; i < partitura.notas.length; i++) {
          const n = partitura.notas[i];
          if (n.t + n.d + 2.5 <= dur - aquec) continue;
          let quando = n.t - dur + aquec;
          let nota = n;
          if (quando < 0.002) {
            /* já vinha a soar antes do ponto de partida: só se toca o que falta */
            const resta = n.d + quando - 0.002;
            if (resta <= 0) continue;
            nota = Object.assign({}, n, { d: resta });
            quando = 0.002;
          }
          tarefas.push({ nota: nota, quando: quando });
        }
      }
      for (let i = 0; i < partitura.notas.length; i++) {
        tarefas.push({ nota: partitura.notas[i], quando: partitura.notas[i].t + aquec });
      }
      tarefas.sort(function (a, b) { return a.quando - b.quando; });

      const passo = AJUSTES_SOM.passoAssar;
      const podeSuspender = incremental !== false && typeof off.suspend === 'function' && typeof off.resume === 'function';
      let proxima = 0;
      let vivas = [];
      const construir = () => {
        const agora = off.currentTime;
        /* sem suspend, cria-se tudo de uma vez (como antes) */
        const limite = podeSuspender ? agora + passo + 0.05 : Infinity;
        for (; proxima < tarefas.length && tarefas[proxima].quando < limite; proxima++) {
          const voz = tocarNota(off, nucleo.entrada, tarefas[proxima].nota, tarefas[proxima].quando, nucleo.ruido, escala);
          if (voz) vivas.push(voz);
        }
        /* tira do grafo as vozes que já acabaram (a libertação chegou a zero) */
        const restantes = [];
        for (let k = 0; k < vivas.length; k++) {
          if (vivas[k].fimTotal < agora - 0.1) limparVoz(vivas[k]); else restantes.push(vivas[k]);
        }
        vivas = restantes;
      };
      const extrair = (resultado) => {
        const inicio = Math.round(aquec * taxa);
        const n = ciclo ? Math.round(dur * taxa) : resultado.length;
        const nUtil = Math.max(1, Math.min(n, resultado.length - inicio));
        const saida = this.ctx.createBuffer(2, nUtil, taxa);
        for (let c = 0; c < 2; c++) {
          const origem = resultado.getChannelData(Math.min(c, resultado.numberOfChannels - 1));
          saida.getChannelData(c).set(origem.subarray(inicio, inicio + nUtil));
        }
        limitarBuffer(saida, AJUSTES_SOM.ganhoAssado, AJUSTES_SOM.tetoAssado, ciclo);
        return saida;
      };
      try {
        construir();
        if (podeSuspender) {
          for (let t = passo; t < total - 0.01; t += passo) {
            off.suspend(t).then(() => { construir(); return off.resume(); }).catch(reject);
          }
        }
        off.startRendering().then((resultado) => {
          try { resolve(extrair(resultado)); } catch (e) { reject(e); }
        }, reject);
      } catch (e) { reject(e); }
    });
  }

  /* ---------- efeitos ---------- */

  tocar(nome, escala) {
    if (!this.ativo) return;
    this.iniciar();
    if (!this.ctx) return;
    /* Áudio ainda bloqueado (ou a desbloquear): guarda o pedido e toca-o no
       instante do desbloqueio, a começar do princípio. Ficam no máximo 3. */
    if (this.ctx.state !== 'running') {
      this.efeitosPendentes.push({ nome: nome, escala: escala });
      if (this.efeitosPendentes.length > 3) this.efeitosPendentes.shift();
      return;
    }
    this.tocarEfeitoAgora(nome, escala);
  }

  tocarEfeitoAgora(nome, escala) {
    if (!this.ativo || !this.ctx) return;
    const esc = escala || 1;
    const buffer = esc === 1 ? this.buffers[nome + ':fx'] : null;
    let r;
    if (buffer) {
      r = new ReproducaoBuffer(this, buffer, { loop: false });
    } else {
      const partitura = this.notas(nome);
      if (!partitura.notas.length) return;
      r = new Reproducao(this, partitura, { loop: false, escala: esc });
      /* Da próxima vez já toca assado. */
      if (esc === 1) this.preparar(nome, false, false);
    }
    r.comecar(0.04);
    this.efeitos.push(r);
    if (this.efeitos.length > 3) this.efeitos.shift().parar();
  }

  /* ---------- música ---------- */

  tocarMusica(nome, atrasoMs) {
    if (!this.ativo) return;
    /* O mesmo pedido repetido logo a seguir não reinicia a faixa. */
    const agora = Date.now();
    if (this.musica === nome && agora - this.pedidoMusicaEm < 800 &&
        (this.reproducaoMusica || this.musicaPendente || this.temporizadorMusica || this.pedidoMusica)) return;
    this.pedidoMusicaEm = agora;

    this.iniciar();
    if (!this.ctx) return;
    this.pararMusica();
    this.musica = nome;

    /* Áudio ainda bloqueado: fica registado e arranca no instante exacto do
       desbloqueio (ver aoMudarEstado). O atraso conta a partir daí. */
    if (this.ctx.state !== 'running') {
      this.musicaPendente = { nome: nome, atrasoMs: atrasoMs || 0 };
      return;
    }
    this.arrancarMusica(nome, atrasoMs);
  }

  arrancarMusica(nome, atrasoMs) {
    const lancar = () => {
      this.temporizadorMusica = null;
      if (this.musica !== nome || !this.ativo || !this.ctx) return;
      this.lancarMusica(nome);
    };
    if (atrasoMs) this.temporizadorMusica = setTimeout(lancar, atrasoMs);
    else lancar();
  }

  /* Usa o buffer assado; se ainda estiver a ser assado espera um pouco por ele
     (priorizando-o); se demorar demais ou não houver suporte, toca em tempo real. */
  lancarMusica(nome) {
    const buffer = this.buffers[nome + ':loop'];
    if (buffer) { this.musicaComBuffer(buffer, nome); return; }
    if (!this.podeAssar(nome + ':loop')) { this.musicaEmTempoReal(nome); return; }

    const pedido = { nome: nome, feito: false, espera: null };
    this.pedidoMusica = pedido;
    const iniciar = (assado) => {
      if (pedido.feito) return;
      pedido.feito = true;
      clearTimeout(pedido.espera);
      if (this.pedidoMusica !== pedido) return;
      this.pedidoMusica = null;
      if (this.musica !== nome || !this.ativo) return;
      if (assado) this.musicaComBuffer(assado, nome); else this.musicaEmTempoReal(nome);
    };
    pedido.espera = setTimeout(function () { iniciar(null); }, AJUSTES_SOM.esperaAssado);
    this.preparar(nome, true, true).then(iniciar);
  }

  musicaComBuffer(buffer, nome) {
    if (typeof console !== 'undefined') console.info('[som] música ' + (nome || '') + ': a tocar o som assado (sem síntese ao vivo)');
    const r = new ReproducaoBuffer(this, buffer, { loop: true });
    r.comecar(0.05);
    this.reproducaoMusica = r;
  }

  musicaEmTempoReal(nome) {
    if (typeof console !== 'undefined') console.warn('[som] música ' + nome + ': a tocar em TEMPO REAL (síntese ao vivo). Só acontece se o assado falhar ou demorar mais de ' + (AJUSTES_SOM.esperaAssado / 1000) + ' s; pode arranhar em máquinas lentas.');
    const partitura = this.notas(nome);
    if (!partitura.notas.length) return;
    const r = new Reproducao(this, partitura, { loop: true, escala: 0.82 });
    r.comecar(0.08);
    this.reproducaoMusica = r;
  }

  pararMusica() {
    this.musica = null;
    this.musicaPendente = null;
    if (this.pedidoMusica) {
      clearTimeout(this.pedidoMusica.espera);
      this.pedidoMusica = null;
    }
    if (this.temporizadorMusica) {
      clearTimeout(this.temporizadorMusica);
      this.temporizadorMusica = null;
    }
    if (this.reproducaoMusica) {
      this.reproducaoMusica.parar();
      this.reproducaoMusica = null;
    }
  }

  pararTudo() {
    this.pararMusica();
    this.pararEfeitos();
  }

  /* Renderização sem altifalante, usada para verificar o sintetizador. */
  renderizarOffline(nome, segundos) {
    const C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!C) return Promise.reject(new Error('sem OfflineAudioContext'));
    const taxa = 44100;
    const ctx = new C(2, Math.max(1, Math.floor(taxa * segundos)), taxa);
    const cadeia = criarCadeia(ctx, ganhoDeVolume(this.volume));
    const partitura = this.notas(nome);
    for (let i = 0; i < partitura.notas.length; i++) {
      const nota = partitura.notas[i];
      if (nota.t > segundos - 0.05) continue;
      tocarNota(ctx, cadeia.entrada, nota, 0.02 + nota.t, cadeia.ruido, 0.82);
    }
    return ctx.startRendering();
  }
}

if (typeof module !== 'undefined') module.exports = { Som: Som, familiaDe: familiaDe };

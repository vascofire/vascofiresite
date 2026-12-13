/* Liga o motor original ao fantasma, aos ecrãs e ao menu de pausa. */

const $ = (id) => document.getElementById(id);
const motor = new Motor();
const fantasma = new Fantasma($('fantasma'));
const som = new Som();

const ecras = {
  inicio: $('ecra-inicio'),
  categoria: $('ecra-categoria'),
  jogo: $('ecra-jogo'),
  aviso: $('ecra-aviso'),
  palpite: $('ecra-palpite'),
  fim: $('ecra-fim')
};

let fase = 'inicio';
let ocupado = false;
let espera = null;
let ultimaFala = '';
let emPausa = false;
let esperaPensar = null;
let estadoAntesDaPausa = null;
let focoAntes = null;      /* elemento com o foco antes de abrir a pausa */
let esperaFn = null;       /* o que o temporizador atual vai fazer (para a pausa o retomar) */
let esperaFim = 0;
let pendentePausa = null;

/* O armazenamento pode estar bloqueado (modo privado, definições do browser):
   nesse caso o jogo continua, só não guarda o volume. */
function lerGuardado(chave, defeito) {
  try {
    const v = localStorage.getItem(chave);
    return v === null ? defeito : v;
  } catch (e) {
    return defeito;
  }
}

function guardar(chave, valor) {
  try { localStorage.setItem(chave, String(valor)); } catch (e) { /* sem armazenamento */ }
}

let volume = Number(lerGuardado('20p-volume', 7));
if (!Number.isFinite(volume)) volume = 7;
volume = Math.max(0, Math.min(10, Math.round(volume)));
let abafado = false;       /* música mais baixa enquanto o menu de pausa está aberto */

function sorte(lista) {
  let escolhida = lista[Math.floor(Math.random() * lista.length)];
  if (escolhida === ultimaFala && lista.length > 1) {
    escolhida = lista[(lista.indexOf(escolhida) + 1) % lista.length];
  }
  ultimaFala = escolhida;
  return escolhida;
}

function escrever(id, texto) {
  $(id).textContent = texto;
}

/* C0008i.m300a(): cada grupo de comentários (121-130, 131-140, 141-150)
   aparece uma só vez, no momento calculado pelo motor. */
let ultimoGrupo = null;
function falaDoComentario() {
  const grupo = motor.comentario;
  motor.comentario = null;
  ultimoGrupo = grupo;
  if (grupo === null) return '';
  return sorte([T.pensar1, T.pensar2, T.pensar3][grupo]);
}

function mostrarEcra(nome) {
  Object.entries(ecras).forEach(function ([chave, el]) {
    el.classList.toggle('ativo', chave === nome);
  });
  const emJogo = nome === 'categoria' || nome === 'jogo' || nome === 'palpite';
  $('progresso').hidden = !(nome === 'jogo' || nome === 'palpite');
  $('pausa').hidden = !emJogo;
}

function limparEspera() {
  if (espera) {
    clearTimeout(espera);
    espera = null;
  }
  if (esperaPensar) {
    clearTimeout(esperaPensar);
    esperaPensar = null;
  }
  esperaFn = null;
  pendentePausa = null;
}

/* Fase "a pensar": começa um pouco depois da reacção e antes da etapa seguinte. */
function pensarDepois(ms) {
  if (esperaPensar) clearTimeout(esperaPensar);
  esperaPensar = setTimeout(function () {
    esperaPensar = null;
    if (fase !== 'jogo' || emPausa) return;
    fantasma.definir('pensar');
    fantasma.olharPara(0.55, -0.5, 520);
  }, ms);
}

function esperar(ms, fn) {
  limparEspera();
  esperaFn = fn;
  esperaFim = Date.now() + ms;
  espera = setTimeout(function () {
    espera = null;
    esperaFn = null;
    fn();
  }, ms);
}

function atualizarProgresso() {
  /* Até Q20 o jogo promete 20 perguntas; depois dos palpites de controlo o
     original vai até Q30 (f395a > 30 desiste). No prolongamento a barra
     recomeça noutra cor (Q21-Q30), em vez de recuar de 100% para 70%. */
  const extra = motor.numero > motor.limite;
  const total = extra ? 30 : motor.limite;
  const n = Math.min(motor.numero, total);
  const fracao = extra ? (n - motor.limite) / (total - motor.limite) : n / total;
  const caixa = $('barra-caixa');
  const barra = $('barra');
  const mudou = caixa.classList.contains('extra') !== extra;
  const texto = 'Pergunta ' + n + ' de ' + total + (extra ? ' · prolongamento' : '');
  escrever('contador', texto);
  if (mudou) barra.style.transition = 'none';
  caixa.classList.toggle('extra', extra);
  barra.style.width = fracao * 100 + '%';
  if (mudou) {
    void barra.offsetWidth;
    barra.style.transition = '';
  }
  caixa.setAttribute('aria-valuemax', String(total));
  caixa.setAttribute('aria-valuenow', String(n));
  caixa.setAttribute('aria-valuetext', texto);
}

function iniciar() {
  limparEspera();
  fecharPausa();
  ocupado = false;
  motor.reiniciar();
  atualizarProgresso();   /* repõe o contador, para não ficar o da partida anterior */
  fase = 'categoria';
  document.querySelector('.palco').classList.remove('celebrar');
  mostrarEcra('categoria');
  escrever('fala-categoria', T.iniciar);
  escrever('pergunta-categoria', T.perguntaCategoria);
  fantasma.definir('idle');
  fantasma.olharPara(0.25, -0.1, 1200);
  fantasma.definirConfianca(0);
  som.iniciar();
  /* Ecrã 29 do original: jingle de entrada (som21) uma vez; depois entra a
     música de jogo (som12, f306a[1]) em ciclo. */
  som.pararEfeitos();
  som.pararMusica();
  som.tocar('som21');
  som.tocarMusica('som12', 3100);
}

function escolherCategoria(categoria) {
  if (ocupado) return;
  ocupado = true;
  motor.definirCategoria(categoria);
  fantasma.definir('pensar');
  esperar(500, function () {
    ocupado = false;
    proxima();
  });
}

function proxima() {
  limparEspera();
  ocupado = false;
  tratarEtapa(motor.proximaEtapa());
}

function mostrarPergunta(etapa) {
  mostrarEcra('jogo');
  atualizarProgresso();
  $('pergunta-texto').textContent = T.pergunta(motor.numero, PERGUNTAS[etapa.pergunta]);
  escrever('fala', falaDoComentario());
  fantasma.definirConfianca(((16 - motor.numFortes) + motor.numero) / 36);
  fantasma.definir(ultimoGrupo === 2 ? 'esperancoso' : 'curioso');
  fantasma.olharPara(-0.35, 0.15, 1600);
}

/* Reacção imediata à resposta dada (rosto distinto por tipo de resposta). */
function reagir(chave) {
  if (chave === 'sim' || chave === 'provavelmente') {
    fantasma.definir('satisfeito');
    fantasma.olharPara(0.3, -0.35, 700);
  } else if (chave === 'nao' || chave === 'pouco_provavel') {
    fantasma.definir('desconfiado');
    fantasma.olharPara(-0.6, -0.1, 700);
  } else if (chave === 'irrelevante') {
    fantasma.definir('confuso');
    fantasma.olharPara(0.45, -0.45, 700);
  } else {
    fantasma.definir('confuso');
    fantasma.olharPara(0, 0.55, 700);
  }
}

function responder(chave) {
  if (ocupado || fase !== 'jogo' || emPausa) return;
  if (!motor.perguntaAtual && motor.perguntaAtual !== 0) return;
  ocupado = true;
  motor.responder(motor.perguntaAtual, CODIGOS[chave]);
  motor.perguntaAtual = null;
  reagir(chave);
  if (motor.desconhecidos >= 10) {
    esperar(780, palavraDesconhecida);
    pensarDepois(260);
    return;
  }
  esperar(chave === 'desconhecido' ? 780 : 620, function () {
    ocupado = false;
    proxima();
  });
  /* Depois de `esperar` (que limpa temporizadores), agenda a fase a pensar. */
  pensarDepois(260);
}

/* Bloco 84 de l5_0: a palavra não é reconhecível. C0008i.m301a() devolve
   f357a[14] (84) quando C0009j.m323a()==5, o que acontece depois de 10
   respostas "Desconhecido" (C0009j.f396e >= 10). O jogo recomeça em seguida. */
function palavraDesconhecida() {
  limparEspera();
  ocupado = true;
  fase = 'aviso';
  mostrarEcra('aviso');
  escrever('fala-aviso', T.desconhecida);
  fantasma.definir('confuso');
  fantasma.olharPara(-0.45, 0.35, 1600);
  /* f306a[8] (som22) é o som de espera do original. */
  som.pararMusica();
  som.tocar('som22');
  esperar(3800, iniciar);
}

function mostrarPalpite(etapa) {
  mostrarEcra('palpite');
  atualizarProgresso();
  $('palpite-texto').textContent = T.palpite(motor.numero, OBJETOS[etapa.objeto]);
  escrever('fala-palpite', falaDoComentario());
  fantasma.definirConfianca(1);
  fantasma.definir('confiante');
  fantasma.olharPara(0, 0.3, 2200);
}

function acertou() {
  if (ocupado) return;
  ocupado = true;
  limparEspera();
  som.pararMusica();
  /* f306a[6] (som19) é o som de acerto do original. */
  som.tocar('som19');
  const primeiro = estatisticas.jogos === 0;   /* 1.º jogo: texto 110 do original */
  registarJogo(true);
  $('fim-texto').textContent = primeiro ? T.primeiroAcerto : sorte(T.acerto);
  $('outra-vez').textContent = T.jogarOutraVez;
  fase = 'fim';
  mostrarEcra('fim');
  fantasma.definir('feliz');
  fantasma.olharPara(0, 0.1, 4000);
  document.querySelector('.palco').classList.add('celebrar');
  $('outra-vez').focus({ preventScroll: true });
}

function tratarEtapa(etapa) {
  if (etapa.tipo === 'pergunta') {
    motor.perguntaAtual = etapa.pergunta;
    fase = 'jogo';
    mostrarPergunta(etapa);
  } else if (etapa.tipo === 'adivinhar') {
    fase = 'palpite';
    mostrarPalpite(etapa);
  } else {
    mostrarDerrota();
  }
}

function falhou() {
  if (ocupado || fase !== 'palpite') return;
  ocupado = true;
  limparEspera();
  som.tocar('som20');
  fantasma.definir('triste');
  fantasma.olharPara(0, 0.6, 1200);
  const etapa = motor.rejeitarPalpite();
  esperar(1050, function () {
    ocupado = false;
    tratarEtapa(etapa);
  });
}

function perto() {
  if (ocupado || fase !== 'palpite') return;
  ocupado = true;
  limparEspera();
  fantasma.definir('curioso');
  fantasma.olharPara(0, -0.2, 1200);
  const etapa = motor.aproximar();
  esperar(1050, function () {
    ocupado = false;
    tratarEtapa(etapa);
  });
}

function mostrarDerrota() {
  limparEspera();
  ocupado = false;
  som.pararMusica();
  const primeiro = estatisticas.jogos === 0;   /* 1.º jogo: texto 111 do original */
  $('fim-texto').textContent = primeiro ? T.primeiraDerrota : sorte(T.falhou);
  registarJogo(false);
  $('outra-vez').textContent = T.jogarOutraVez;
  fase = 'fim';
  mostrarEcra('fim');
  fantasma.definir('triste');
  fantasma.olharPara(0, 0.65, 4000);
  $('outra-vez').focus({ preventScroll: true });
}

/* ---------- pausa, volume e sons ---------- */

function pintarVolume() {
  $('volume').setAttribute('aria-valuenow', String(volume));
  document.querySelectorAll('#volume i').forEach(function (barra) {
    barra.classList.toggle('cheia', Number(barra.dataset.n) <= volume);
  });
  som.definirVolume((volume / 10) * (abafado ? 0.4 : 1));
  guardar('20p-volume', volume);
}

function mudarVolume(v) {
  volume = v;
  abafado = false;   /* ao mexer no volume ouve-se o nível escolhido */
  pintarVolume();
}

/* Diálogo modal: o Tab roda só dentro do menu de pausa. */
function prenderFoco(e) {
  const itens = Array.from($('pausa-caixa').querySelectorAll('button, [tabindex="0"]'))
    .filter(function (el) { return !el.closest('[hidden]') && !el.disabled; });
  if (!itens.length) return;
  const primeiro = itens[0];
  const ultimo = itens[itens.length - 1];
  const ativo = document.activeElement;
  if (!itens.includes(ativo) || (e.shiftKey && ativo === primeiro)) {
    e.preventDefault();
    (e.shiftKey && itens.includes(ativo) ? ultimo : primeiro).focus({ preventScroll: true });
  } else if (!e.shiftKey && ativo === ultimo) {
    e.preventDefault();
    primeiro.focus({ preventScroll: true });
  }
}

function abrirPausa() {
  if (fase === 'inicio' || fase === 'fim' || emPausa) return;
  emPausa = true;
  estadoAntesDaPausa = fantasma.estado;
  focoAntes = document.activeElement;
  /* Congela o jogo: o que estava à espera retoma quando se continua. */
  if (espera) {
    clearTimeout(espera);
    espera = null;
    pendentePausa = { fn: esperaFn, ms: Math.max(0, esperaFim - Date.now()) };
    esperaFn = null;
  }
  if (esperaPensar) {
    clearTimeout(esperaPensar);
    esperaPensar = null;
  }
  abafado = true;
  pintarVolume();
  fantasma.definir('sonolento');
  $('pausa-caixa').hidden = false;
  $('confirmar').hidden = true;
  $('confirmar-sair').hidden = true;
  $('continuar').focus({ preventScroll: true });
}

function fecharPausa(retomar) {
  const estava = emPausa;
  if (emPausa && estadoAntesDaPausa) fantasma.definir(estadoAntesDaPausa);
  emPausa = false;
  abafado = false;
  if (estava) pintarVolume();
  $('pausa-caixa').hidden = true;
  $('confirmar').hidden = true;
  $('confirmar-sair').hidden = true;
  const p = pendentePausa;
  pendentePausa = null;
  if (estava && focoAntes && document.contains(focoAntes) && !focoAntes.closest('[hidden]')) {
    focoAntes.focus({ preventScroll: true });
  }
  focoAntes = null;
  if (estava && retomar === true && p && p.fn) esperar(p.ms, p.fn);
}

function alternarSom() {
  som.ligar(!som.ativo);
  $('som-botao').textContent = som.ativo ? T.simCurto : T.naoCurto;
}

/* ---------- estatísticas ---------- */

let esperaRepor = null;

/* Estatísticas locais, como no original (texto 58): jogos ganhos de jogados,
   perguntas por jogo (todos os jogos) e categoria favorita (1.ª resposta de cada jogo). */
const CHAVE_ESTATISTICAS = '20p-estatisticas';

function estatisticasVazias() {
  return { jogos: 0, vitorias: 0, perguntas: 0, cats: [0, 0, 0, 0, 0] };
}

function lerEstatisticas() {
  try {
    const e = JSON.parse(lerGuardado(CHAVE_ESTATISTICAS, '{}'));
    if (!Array.isArray(e.cats) || e.cats.length !== 5) return estatisticasVazias();
    const n = function (v) { return Math.max(0, Math.floor(Number(v) || 0)); };
    return { jogos: n(e.jogos), vitorias: n(e.vitorias), perguntas: n(e.perguntas), cats: e.cats.map(n) };
  } catch (err) {
    return estatisticasVazias();
  }
}

let estatisticas = lerEstatisticas();

function registarJogo(fantasmaGanhou) {
  const e = estatisticas;
  e.jogos += 1;
  if (fantasmaGanhou) e.vitorias += 1;
  e.perguntas += Math.max(0, Math.min(30, fantasmaGanhou ? motor.numero : motor.numero - 1));
  const cat = motor.respostas.length ? motor.respostas[0].codigo : 0;   /* 1..4 = Animal..Outro; 0 = Desconhecido */
  e.cats[cat === 0 ? 4 : cat - 1] += 1;
  guardar(CHAVE_ESTATISTICAS, JSON.stringify(e));
  atualizarDados();
}

function categoriaFavorita() {
  const c = estatisticas.cats;
  let melhor = 0;
  for (let i = 1; i < 5; i++) if (c[i] > c[melhor]) melhor = i;
  return T.categorias[c[melhor] === 0 ? 4 : melhor];
}

function atualizarDados() {
  const e = estatisticas;
  $('dados').hidden = e.jogos === 0;
  if (e.jogos) {
    $('estatisticas-txt').textContent = 'O fantasma acertou ' + e.vitorias + ' de ' + e.jogos +
      (e.jogos === 1 ? ' jogo' : ' jogos') + ' (' + Math.round((100 * e.vitorias) / e.jogos) + '%) · ' +
      (e.perguntas / e.jogos).toFixed(1).replace('.', ',') + ' perguntas por jogo · categoria favorita: ' +
      categoriaFavorita();
  }
}

function reporEstatisticas() {
  const botao = $('repor');
  if (!esperaRepor) {   /* 1.º clique pede confirmação; 2.º apaga */
    botao.textContent = 'Tens a certeza?';
    esperaRepor = setTimeout(function () {
      esperaRepor = null;
      botao.textContent = 'Repor estatísticas';
    }, 4000);
    return;
  }
  clearTimeout(esperaRepor);
  esperaRepor = null;
  botao.textContent = 'Repor estatísticas';
  estatisticas = estatisticasVazias();
  guardar(CHAVE_ESTATISTICAS, JSON.stringify(estatisticas));
  atualizarDados();
}

/* ---------- eventos ---------- */

$('comecar').addEventListener('click', iniciar);
$('outra-vez').addEventListener('click', iniciar);
$('marca').addEventListener('click', function (e) {
  e.preventDefault();
  iniciar();
});
$('pausa').addEventListener('click', abrirPausa);
$('continuar').addEventListener('click', function () { fecharPausa(true); });
$('sair').addEventListener('click', function () {
  $('confirmar').hidden = true;
  $('confirmar-sair').hidden = false;
});
$('sair-nao').addEventListener('click', function () {
  $('confirmar-sair').hidden = true;
  $('sair').focus({ preventScroll: true });
});
$('sair-sim').addEventListener('click', voltarAoInicio);

/* A frase final original falava da tecla rápida direita; aqui o mesmo
   regresso ao menu principal é feito pelo botão. */
function voltarAoInicio() {
  fecharPausa();
  limparEspera();
  ocupado = false;
  motor.reiniciar();
  atualizarProgresso();
  fase = 'inicio';
  document.querySelector('.palco').classList.remove('celebrar');
  mostrarEcra('inicio');
  /* Nos ecrãs 0/1/2/3/5/15/19/37 do original toca a música de título (som13). */
  som.tocarMusica('som13');
  fantasma.definir('idle');
  fantasma.olharPara(0.25, -0.15, 1200);
  fantasma.definirConfianca(0);
}

document.querySelectorAll('.cat').forEach(function (botao) {
  botao.addEventListener('click', function () {
    escolherCategoria(botao.dataset.categoria);
  });
});

$('acertei').addEventListener('click', acertou);
$('falhou').addEventListener('click', falhou);
$('perto').addEventListener('click', perto);
$('menu-fim').addEventListener('click', voltarAoInicio);

$('reiniciar').addEventListener('click', function () {
  $('confirmar').hidden = false;
});
$('reiniciar-nao').addEventListener('click', function () {
  $('confirmar').hidden = true;
  $('reiniciar').focus({ preventScroll: true });
});
$('reiniciar-sim').addEventListener('click', function () {
  fecharPausa();
  iniciar();
});

document.querySelectorAll('#volume i').forEach(function (barra) {
  barra.addEventListener('click', function () {
    mudarVolume(Number(barra.dataset.n));
  });
});

$('volume').addEventListener('keydown', function (e) {
  if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
    e.preventDefault();
    mudarVolume(Math.min(10, volume + 1));
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
    e.preventDefault();
    mudarVolume(Math.max(0, volume - 1));
  }
});

$('som-botao').addEventListener('click', alternarSom);
$('repor').addEventListener('click', reporEstatisticas);

document.querySelectorAll('.resp').forEach(function (botao) {
  botao.addEventListener('click', function () {
    responder(botao.dataset.resposta);
  });
});

document.addEventListener('keydown', function (e) {
  if (e.repeat || (e.target.closest && e.target.closest('input, textarea'))) return;
  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
    e.preventDefault();
    if (emPausa) fecharPausa(true); else abrirPausa();
    return;
  }
  if (emPausa) {
    if (e.key === 'Tab') prenderFoco(e);
    return;
  }
  if (fase === 'inicio' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    iniciar();
    return;
  }
  if (fase === 'categoria' && !ocupado) {
    const categorias = ['animal', 'vegetal', 'mineral', 'outro', 'desconhecido'];
    const i = Number(e.key) - 1;
    if (i >= 0 && i < categorias.length) {
      e.preventDefault();
      escolherCategoria(categorias[i]);
    }
    return;
  }
  if (fase === 'jogo' && !ocupado) {
    const mapa = {
      '1': 'sim', '2': 'nao', '3': 'provavelmente',
      '4': 'pouco_provavel', '5': 'irrelevante', '6': 'desconhecido'
    };
    if (mapa[e.key]) {
      e.preventDefault();
      responder(mapa[e.key]);
    }
  } else if (fase === 'palpite' && !ocupado) {
    if (e.key === '1') { e.preventDefault(); acertou(); }
    if (e.key === '2') { e.preventDefault(); falhou(); }
    if (e.key === '3') { e.preventDefault(); perto(); }
  }
});

/* O original abre com o jingle de entrada (som21) e depois a música de título
   (som13). Pede-se logo ao arrancar: o browser só deixa ouvir áudio depois de um
   gesto, mas a Som guarda o pedido e toca-o no instante exacto em que o áudio
   desbloqueia (já ao abrir, se o browser deixar; senão, no primeiro clique,
   toque ou tecla em qualquer ponto da página). Se o primeiro gesto for um dos
   botões que arrancam o jogo, iniciar() cancela este pedido e toca o seu próprio
   jingle. */
let sequenciaInicialFeita = false;

function tocarSequenciaInicial() {
  if (sequenciaInicialFeita || !som.ativo) return;
  sequenciaInicialFeita = true;
  som.tocar('som21');
  som.tocarMusica('som13', 3100);
}

/* Enquanto o browser bloquear o som, avisa o jogador de como o ativar (só
   aparece se o bloqueio durar mais do que um instante). */
function mostrarDicaSom() {
  const dica = $('dica-som');
  if (!dica) return;
  som.aoDesbloquear = function () { dica.hidden = true; };
  setTimeout(function () {
    if (fase === 'inicio' && som.ativo && !som.desbloqueado()) dica.hidden = false;
  }, 700);
}

/* arranque */
atualizarDados();
mostrarEcra('inicio');
pintarVolume();
$('som-botao').textContent = T.simCurto;
fantasma.definir('idle');
fantasma.olharPara(0.25, -0.15, 2000);
tocarSequenciaInicial();
mostrarDicaSom();

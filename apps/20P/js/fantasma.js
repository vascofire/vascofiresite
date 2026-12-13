/* Fantasma expressivo: olhar, pestanejos, sobrancelhas e boca animados. */

/* Pontos de controlo da orla inferior (coordenadas do desenho original).
   caminhoSilhueta() recentra-os no eixo do rosto (x=160): corpo de 60 a 260. */
const CAUDA = [
  [62, 313, 71, 319, 80, 313],
  [89, 306, 95, 317, 100, 326],
  [105, 336, 114, 338, 122, 329],
  [130, 319, 138, 329, 143, 338],
  [148, 348, 157, 350, 165, 341],
  [173, 331, 181, 341, 186, 350],
  [191, 360, 200, 362, 208, 353],
  [216, 343, 224, 353, 229, 344],
  [234, 335, 240, 324, 249, 331],
  [258, 337, 267, 331, 267, 318]
];

class Fantasma {
  constructor(svg) {
    this.svg = svg;
    this.corpo = svg.querySelector('#corpo');
    this.silhueta = svg.querySelector('#silhueta');
    /* corpo, recorte e luz de contorno partilham o mesmo caminho animado */
    this.formas = Array.from(svg.querySelectorAll('[data-silhueta]'));
    /* Com "reduzir movimento" a cauda fica parada e sem respiração; o CSS já trata do resto. */
    this.reduzir = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    /* Vento: brisa de fundo mais rajadas ocasionais. */
    this.vento = 0.16;
    this.rajadaT = -1;
    this.rajadaForca = 0;
    this.proximoVento = 2.5;
    this.flutuar = svg.querySelector('#flutuar');
    this.pupilas = Array.from(svg.querySelectorAll('.pupila'));
    this.palpebras = Array.from(svg.querySelectorAll('.palpebra'));
    /* camadas do olho: a pupila e os reflexos movem-se à parte da íris */
    this.camadas = this.pupilas.map((g) => ({
      g,
      nucleo: g.querySelector('.nucleo'),
      brilhos: Array.from(g.querySelectorAll('.brilho'))
    }));
    this.sobraEsq = svg.querySelector('#sobrancelha-esq');
    this.sobraDir = svg.querySelector('#sobrancelha-dir');
    this.boca = svg.querySelector('#boca');
    this.aura = svg.querySelector('#aura');

    this.olhos = { esq: { x: 120, y: 176 }, dir: { x: 200, y: 176 } };
    this.rato = { x: 0, y: 0 };
    this.ratoAtivo = false;
    this.ultimoRato = -Infinity;
    this.esperaRato = 2000;   /* ms parado até voltar a olhar para o jogador */
    this.olharFixo = null;
    this.t = 0;
    this.piscarInicio = null;
    this.proximoPiscar = 2.2 + Math.random() * 2.5;
    this.piscarDuplo = false;

    this.estado = 'idle';
    this.olhar = { x: 0, y: 0 };
    this.alvo = Object.assign({}, this.preset('idle'));
    this.atual = Object.assign({}, this.alvo);
    this.brilho = 0;
    this.confianca = 0;      /* 0..1: quão perto o fantasma sente estar da resposta */
    this.confAtual = 0;

    this.aplicar(0);
    this.ligarRato();
    this.ultimo = performance.now();
    this.animar = this.animar.bind(this);
    requestAnimationFrame(this.animar);
    /* Ao voltar ao separador o relógio é reiniciado, para o fantasma retomar
       sem um salto brusco de expressão. */
    document.addEventListener('visibilitychange', () => {
      this.ultimo = performance.now();
    });
  }

  preset(nome) {
    const base = {
      abertura: 0.06, sobraY: 0, sobraE: 0, sobraD: 0,
      bocaW: 34, bocaC: 3, bocaA: 0, bocaS: 0,
      pupila: 1, inclinacao: 0, aura: 0.5
    };
    const presets = {
      idle: {},
      curioso: { abertura: -0.04, sobraY: -10, sobraE: -4, sobraD: 4, bocaW: 24, bocaC: 0, bocaA: 14, inclinacao: -4, pupila: 1.1, aura: 0.62 },
      pensar: { abertura: 0.2, sobraY: -3, sobraE: -10, sobraD: 4, bocaW: 18, bocaC: 0, bocaS: 3, inclinacao: 4, pupila: 0.95, aura: 0.55 },
      feliz: { abertura: 0.04, sobraY: -7, sobraE: -4, sobraD: 4, bocaW: 62, bocaC: 16, inclinacao: 0, pupila: 1.08, aura: 0.72 },
      orgulhoso: { abertura: 0.03, sobraY: -6, sobraE: -3, sobraD: 3, bocaW: 50, bocaC: 12, inclinacao: -2, pupila: 1.06, aura: 0.8 },
      surpreso: { abertura: -0.18, sobraY: -11, sobraE: -2, sobraD: 2, bocaW: 24, bocaC: 0, bocaA: 16, inclinacao: 0, pupila: 1.35, aura: 0.85 },
      triste: { abertura: 0.3, sobraY: 3, sobraE: -12, sobraD: 12, bocaW: 36, bocaC: -12, inclinacao: -3, pupila: 0.85, aura: 0.35 },
      desconfiado: { abertura: 0.12, sobraY: -3, sobraE: 16, sobraD: -16, bocaW: 30, bocaC: 3, bocaS: 12, inclinacao: -3, pupila: 0.95, aura: 0.42 },
      sonolento: { abertura: 0.5, sobraY: 2, bocaW: 24, bocaC: 2, pupila: 0.9, inclinacao: 5, aura: 0.3 },
      satisfeito: { abertura: 0, sobraY: -5, sobraE: -1, sobraD: 1, bocaW: 44, bocaC: 9, bocaS: 4, inclinacao: 3, pupila: 1.04, aura: 0.66 },
      confiante: { abertura: 0.16, sobraY: -2, sobraE: -24, sobraD: 10, bocaW: 36, bocaC: 9, bocaS: 18, inclinacao: -8, pupila: 1.08, aura: 0.74 },
      esperancoso: { abertura: -0.12, sobraY: -12, sobraE: -4, sobraD: 4, bocaW: 22, bocaC: 0, bocaA: 8, inclinacao: 3, pupila: 1.2, aura: 0.7 },
      confuso: { abertura: -0.05, sobraY: -7, sobraE: 12, sobraD: -12, bocaW: 22, bocaC: -3, bocaS: 8, inclinacao: 5, pupila: 1.15, aura: 0.45 }
    };
    return Object.assign(base, presets[nome] || {});
  }

  definirConfianca(v) {
    this.confianca = Math.max(0, Math.min(1, v));
  }

  definir(nome) {
    this.estado = nome;
    this.alvo = this.preset(nome);
  }

  olharPara(x, y, duracao) {
    this.olharFixo = { x, y, ate: performance.now() + (duracao || 1200) };
  }

  /* Os olhos seguem o ponteiro enquanto ele se mexe; a pose momentânea de
     olhar (olharPara) cede ao ponteiro logo que haja movimento. */
  ligarRato() {
    const seguir = (e) => {
      const r = this.svg.getBoundingClientRect();
      if (!r.width) return;
      const nx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      const ny = (e.clientY - (r.top + r.height * 0.45)) / (r.height / 2);
      this.rato.x = Math.max(-1, Math.min(1, nx));
      this.rato.y = Math.max(-1, Math.min(1, ny));
      this.ratoAtivo = true;
      this.ultimoRato = performance.now();
      this.olharFixo = null;
    };
    /* pointerdown: em ecrãs tácteis não há pointermove sem arrastar */
    window.addEventListener('pointermove', seguir, { passive: true });
    window.addEventListener('pointerdown', seguir, { passive: true });
  }

  caminhoBoca(cx, cy, w, c, a, s) {
    const x1 = cx - w / 2 + s * 0.4;
    const x2 = cx + w / 2 + s * 0.4;
    if (a > 1) {
      return `M${x1} ${cy}Q${cx + s * 0.3} ${cy + a * 1.15} ${x2} ${cy}Q${cx + s * 0.3} ${cy + a * 0.32} ${x1} ${cy}Z`;
    }
    return `M${x1} ${cy}Q${cx + s * 0.8} ${cy + c} ${x2} ${cy}`;
  }

  /* Cauda ao vento: a orla inferior verga como tecido — deriva lenta,
     ondulação curta que corre ao longo da barra e empurrão das rajadas. */
  caminhoSilhueta() {
    const t = this.reduzir ? 0 : this.t;
    const v = this.vento;
    const deslocar = (x, y) => {
      x = 60 + (x - 62) * 0.9756;
      const p = Math.pow(Math.max(0, Math.min(1, (y - 280) / 80)), 1.6);
      const onda = t * 2.1 - x * 0.055 - p * 1.2;
      const dx = p * (Math.sin(t * 0.85 + 0.4) * (1.6 + 3.6 * v) +
        Math.sin(onda) * (0.25 + 1.8 * v) + 7.5 * v);
      const dy = p * Math.sin(onda + 1.1) * (0.4 + 1.2 * v);
      return [x + dx, y + dy];
    };
    const n = (v2) => (Math.round(v2 * 100) / 100).toFixed(2);
    let d = 'M160 46C96 46 60 98 60 160V280';
    const inicio = deslocar(62, 300);
    d += `L${n(inicio[0])} ${n(inicio[1])}`;
    for (const s of CAUDA) {
      const a = deslocar(s[0], s[1]);
      const b = deslocar(s[2], s[3]);
      const c = deslocar(s[4], s[5]);
      d += `C${n(a[0])} ${n(a[1])} ${n(b[0])} ${n(b[1])} ${n(c[0])} ${n(c[1])}`;
    }
    return d + 'L260 280V160C260 98 224 46 160 46z';
  }

  animar(agora) {
    this.passo(agora);
    requestAnimationFrame(this.animar);
  }

  passo(agora) {
    const dt = Math.min((agora - this.ultimo) / 1000, 0.06);
    this.ultimo = agora;
    this.t += dt;
    const suave = 1 - Math.pow(0.0008, dt);

    // vento: brisa lenta e, de vez em quando, uma rajada que sopra e passa
    this.proximoVento -= dt;
    if (this.proximoVento <= 0) {
      this.rajadaT = 0;
      /* a maioria são sopros leves; de vez em quando entra uma rajada forte */
      this.rajadaForca = Math.random() < 0.3
        ? 0.85 + Math.random() * 0.15
        : 0.3 + Math.random() * 0.3;
      this.proximoVento = 3 + Math.pow(Math.random(), 1.6) * 8;
    }
    let rajada = 0;
    if (this.rajadaT >= 0) {
      this.rajadaT += dt;
      if (this.rajadaT > 3) this.rajadaT = -1;
      else {
        const subida = Math.min(1, this.rajadaT / 0.4);
        rajada = this.rajadaForca * subida * subida * (3 - 2 * subida) *
          Math.exp(-Math.max(0, this.rajadaT - 0.4) / 0.55);
      }
    }
    this.vento = this.reduzir ? 0.16 : Math.min(1, 0.16 + rajada);

    // pestanejos
    this.proximoPiscar -= dt;
    if (this.proximoPiscar <= 0 && this.piscarInicio === null) {
      this.piscarInicio = this.t;
      this.piscarDuplo = Math.random() < 0.22;
      this.proximoPiscar = 2.4 + Math.random() * 3.6;
    }
    let piscar = 0;
    if (this.piscarInicio !== null) {
      const e = Math.max(0, this.t - this.piscarInicio);   /* >=0: sem "abrir de repente" antes do 2.º pestanejo */
      if (e < 0.1) piscar = e / 0.1;
      else if (e < 0.21) piscar = 1 - (e - 0.1) / 0.11;
      else {
        this.piscarInicio = null;
        if (this.piscarDuplo) {
          this.piscarDuplo = false;
          this.piscarInicio = this.t + 0.1;
        }
      }
    }

    // olhar: ponteiro em movimento, ou o jogador se ele parar 2 segundos
    if (this.ratoAtivo && agora - this.ultimoRato > this.esperaRato) {
      this.ratoAtivo = false;
    }
    let gx;
    let gy;
    const fixo = this.olharFixo && performance.now() < this.olharFixo.ate;
    if (fixo) {
      gx = this.olharFixo.x;
      gy = this.olharFixo.y;
    } else if (this.ratoAtivo) {
      gx = this.rato.x * 0.85;
      gy = this.rato.y * 0.8;
    } else {
      /* parado: encara o jogador, com uma respiração mínima no olhar */
      gx = Math.sin(this.t * 0.5) * 0.05;
      gy = Math.sin(this.t * 0.37) * 0.04;
    }
    this.olhar = this.olhar || { x: 0, y: 0 };
    this.olhar.x += (gx - this.olhar.x) * suave;
    this.olhar.y += (gy - this.olhar.y) * suave;

    // transição dos traços do rosto
    for (const k of ['abertura', 'sobraY', 'sobraE', 'sobraD', 'bocaW', 'bocaC', 'bocaA', 'bocaS', 'pupila', 'inclinacao', 'aura']) {
      this.atual[k] += (this.alvo[k] - this.atual[k]) * suave;
    }

    this.confAtual += (this.confianca - this.confAtual) * suave;
    this.aplicar(piscar);
  }

  aplicar(piscar) {
    const abertura = Math.max(0, Math.min(1, this.atual.abertura + piscar));
    /* a pálpebra de cima desce um pouco quando o olhar vai para baixo */
    const lidY = -86 * (1 - abertura) + Math.max(0, this.olhar.y) * 5;
    for (const p of this.palpebras) p.setAttribute('transform', `translate(0,${lidY.toFixed(2)})`);

    /* Limite do olhar: a íris (r=15.5 x escala) nunca toca a borda da órbita
       (rx=28, ry=33), seja qual for o tamanho da pupila. */
    const raioIris = 15.5 * this.atual.pupila;
    const maxX = Math.max(1, 26 - raioIris);
    const maxY = Math.max(1, 31 - raioIris);
    const pdx = Math.max(-maxX, Math.min(maxX, this.olhar.x * 9.5));
    const pdy = Math.max(-maxY, Math.min(maxY, this.olhar.y * 8.5));
    /* Profundidade: a íris desliza e achata-se ao virar (como numa esfera);
       a pupila adianta-se um pouco à íris; os reflexos quase ficam parados,
       porque vêm da luz e não do olhar. */
    const gx = pdx / maxX;
    const gy = pdy / maxY;
    const s = this.atual.pupila;
    const sx = s * (1 - 0.1 * gx * gx);
    const sy = s * (1 - 0.07 * gy * gy);
    for (const c of this.camadas) {
      const olho = this.olhos[c.g.dataset.olho];
      c.g.setAttribute(
        'transform',
        `translate(${pdx.toFixed(2)},${pdy.toFixed(2)}) translate(${olho.x},${olho.y}) scale(${sx.toFixed(3)},${sy.toFixed(3)}) translate(${-olho.x},${-olho.y})`
      );
      c.nucleo.setAttribute('transform', `translate(${(pdx * 0.3 / sx).toFixed(2)},${(pdy * 0.3 / sy).toFixed(2)})`);
      const bt = `translate(${(-pdx * 0.22 / sx).toFixed(2)},${(-pdy * 0.22 / sy).toFixed(2)})`;
      for (const b of c.brilhos) b.setAttribute('transform', bt);
    }

    this.sobraEsq.setAttribute('transform', `translate(0,${this.atual.sobraY.toFixed(2)}) rotate(${this.atual.sobraE.toFixed(2)},122,128)`);
    this.sobraDir.setAttribute('transform', `translate(0,${this.atual.sobraY.toFixed(2)}) rotate(${this.atual.sobraD.toFixed(2)},198,128)`);

    this.boca.setAttribute('d', this.caminhoBoca(160, 254, this.atual.bocaW, this.atual.bocaC, this.atual.bocaA, this.atual.bocaS));
    const aberta = this.atual.bocaA > 1;
    this.boca.setAttribute('fill', aberta ? '#14324a' : 'none');
    this.boca.setAttribute('stroke', '#1b3a4f');

    const dCorpo = this.caminhoSilhueta();
    for (const f of this.formas) f.setAttribute('d', dCorpo);

    const tm = this.reduzir ? 0 : this.t;
    const respirar = Math.sin(tm * 1.5) * 0.008;
    this.corpo.setAttribute(
      'transform',
      `rotate(${this.atual.inclinacao.toFixed(2)},160,350) translate(0,${(Math.sin(tm * 1.1) * 1.2).toFixed(2)}) scale(${(1 + respirar).toFixed(4)})`
    );
    this.aura.setAttribute('opacity', Math.min(1, this.atual.aura + 0.25 * this.confAtual).toFixed(2));
  }
}

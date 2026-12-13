/* Motor de inferência do 20P — fiel ao C0009j do jogo original.
   Fluxo: Q1 é a categoria; seguem-se perguntas Q2..Q19; o palpite surge em Q20,
   Q24 e Q30 (ou mais cedo se restar 1 candidato forte, ou 2 a partir de Q18). Se
   errar, o jogo continua até Q30, com os comentários de f361a. A categoria entra
   na pontuação como quatro respostas (4 na escolhida, 3 nas restantes), como em m327b.

   FIDELIDADE: comparado com o bytecode original (j.class) em milhares de jogos,
   pergunta a pergunta, incluindo o consumo do gerador aleatório: resultado idêntico.
   Ver a pasta "verificacao" para repetir o teste. Os desvios deliberados estão em
   Motor.OPCOES (desligados). */

const CODIGOS = {
  desconhecido: 0,
  nao: 1,
  sim: 2,
  pouco_provavel: 3,
  provavelmente: 4,
  irrelevante: 5
};

const SINAL = [0, 0, 1, 0, 1, 0, 0];
const ACERTO = [0, 4, 4, 3, 3, 1, 0];
const FALHA = [0, 4, 4, 1, 1, 0, 0];

class Motor {
  constructor(aleatorio) {
    this.aleatorio = aleatorio || Math.random;
    this.bytes = Motor.descodificar(MATRIZ);
    this.melhorObj = 0;   // f392c: melhor candidato da última contagem (persiste, como no original)
    this.reiniciar();
  }

  static descodificar(base64) {
    const bin = typeof atob === 'function'
      ? atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  reiniciar() {
    this.respostas = [];       // f387a/f388b/f389c: {pergunta, tipo, codigo}
    this.palpiteFeitos = new Set();
    this.numero = 1;           // f395a
    this.limite = 20;
    this.desconhecidos = 0;    // f396e
    this.perguntaAtual = null;
    this.palpiteAtual = null;
    this.numFortes = 0;        // f397b
    this.comentario = null;
    this.comentariosVistos = [false, false, false];
    this.alvoComentario = 6 + Math.floor(this.aleatorio() * 4); // f360e[0]: 6..9
  }

  /* M326b: responder a Q1 avança sempre o número; as restantes respostas
     avançam excepto "Desconhecido". */
  definirCategoria(categoria) {
    const indice = CATEGORIAS.indexOf(categoria);
    const codigo = indice >= 0 ? indice + 1 : 0;   // 1..4; 0 = desconhecido
    this.respostas.push({ pergunta: 0, tipo: 0, codigo: codigo });
    this.numero += 1;
    if (codigo === 0) this.desconhecidos += 1;
  }

  /* C0009j.m334a */
  valor(obj, pergunta) {
    const i = obj * PERGUNTAS.length + pergunta;
    return (this.bytes[i >> 2] >> ((3 - (i & 3)) << 1)) & 3;
  }

  /* C0009j.m328a */
  ganho(codigo, obj, pergunta) {
    const b = this.valor(obj, pergunta);
    let v = ((SINAL[codigo] ^ b) & 1) ? -FALHA[codigo] : ACERTO[codigo];
    if ((b & 2) !== 0) v *= 2;
    return v;
  }

  /* C0009j.m327b: soma das respostas registadas, com a categoria tratada como
     quatro respostas (4 na categoria escolhida, 3 nas restantes) e o abandono
     precoce quando a pontuação parcial já é negativa. */
  pontuar(obj) {
    let total = 0;
    for (let i = 0; i < this.respostas.length; i++) {
      const r = this.respostas[i];
      if (r.tipo === 1) continue;          // os palpites não contam
      if (r.codigo === 0) continue;        // "Desconhecido" não informa
      if (r.pergunta === 0) {
        for (let k = 0; k < 4; k++) {
          total += this.ganho(k + 1 === r.codigo ? 4 : 3, obj, k);
        }
      } else {
        total += this.ganho(r.codigo, obj, r.pergunta);
      }
      if (i > 6 && total < 0) break;
    }
    return total;
  }

  /* C0009j.m327b: percorre os objectos pela ordem da base. Quem já foi palpitado
     ou já contradiz as respostas (soma < 0) é descartado e NÃO gasta número
     aleatório; os restantes recebem soma + aleatório(8) e entram numa lista de 16
     (8 com mais de 10 entradas, 5 com mais de 12). O melhor tem de ter valor > 0;
     se ninguém tiver, mantém-se o melhor da vez anterior (f392c), como no original.
     Os candidatos "fortes" são os que ficam dentro da margem k = clamp(melhor/4, 5, 20). */
  calcular() {
    let tamanho = 16;
    if (this.respostas.length > 12) tamanho = 5;
    else if (this.respostas.length > 10) tamanho = 8;

    const valores = [];
    const objetos = [];
    let usados = 0;
    let melhor = 0;
    const total = OBJETOS.length;

    for (let obj = 0; obj < total; obj++) {
      if (this.palpiteFeitos.has(obj)) continue;
      const soma = this.pontuar(obj);
      if (soma < 0) continue;
      const valor = soma + Math.floor(this.aleatorio() * 8);

      let pos;
      if (usados < tamanho) {
        pos = usados++;
      } else {
        let minimo = 1000000;
        pos = -1;
        for (let i = 0; i < tamanho; i++) {
          if (valores[i] <= minimo) { minimo = valores[i]; pos = i; }
        }
        if (pos < 0 || minimo >= valor) continue;
      }
      valores[pos] = valor;
      objetos[pos] = obj;
      if (valor > melhor) {
        this.melhorObj = obj;
        melhor = valor;
      }
    }

    let k = Math.floor(melhor / 4);
    if (k < 5) k = 5;
    if (k > 20) k = 20;
    const corte = melhor - k;
    const fortes = [];
    for (let i = 0; i < usados; i++) {
      if (valores[i] > corte) fortes.push({ obj: objetos[i], valor: valores[i] });
    }
    return { melhorObj: this.melhorObj, fortes: fortes };
  }

  /* C0009j.m329c: a pergunta que melhor divide os candidatos fortes (as respostas
     "fortes" pesam 3). Gasta um aleatório(8) por pergunta ainda não feita e fica
     com a primeira de pontuação máxima; não exige que a pergunta separe os candidatos. */
  escolherPergunta(alvos) {
    let melhor = -1;
    let melhorPontos = -1000;
    for (let q = 4; q < PERGUNTAS.length; q++) {
      if (this.usadasTem(q)) continue;
      let sim = 0;
      let nao = 0;
      for (let i = 0; i < alvos.length; i++) {
        const b = this.valor(alvos[i].obj, q);
        const peso = (b & 2) !== 0 ? 3 : 1;
        if ((b & 1) === 0) nao += peso;
        else sim += peso;
      }
      const pontos = (sim <= nao ? 2 * sim - nao : 2 * nao - sim) + Math.floor(this.aleatorio() * 8);
      if (pontos > melhorPontos) {
        melhorPontos = pontos;
        melhor = q;
      }
    }
    return melhor >= 0 ? melhor : null;
  }

  usadasTem(pergunta) {
    for (let i = 0; i < this.respostas.length; i++) {
      if (this.respostas[i].tipo === 0 && this.respostas[i].pergunta === pergunta) return true;
    }
    return false;
  }

  responder(pergunta, codigo) {
    this.respostas.push({ pergunta: pergunta, tipo: 0, codigo: codigo });
    if (codigo !== 0) this.numero += 1;
    else this.desconhecidos += 1;
  }

  criarPalpite(obj) {
    this.palpiteAtual = obj;
    return { tipo: 'adivinhar', objeto: obj };
  }

  /* M326b: o palpite errado risca o objecto e avança um número; o jogo segue
     para a pergunta seguinte (Q21/Q25/Q31), tal como no original. */
  depoisDoPalpite() {
    if (this.palpiteAtual !== null) {
      this.palpiteFeitos.add(this.palpiteAtual);
      /* Opção: objectos com o mesmo nome (ex.: "um rato") contam como o mesmo palpite.
         O original só exclui o índice palpitado. */
      if (Motor.OPCOES.excluirMesmoNome) {
        const nome = OBJETOS[this.palpiteAtual];
        for (let i = 0; i < OBJETOS.length; i++) {
          if (OBJETOS[i] === nome) this.palpiteFeitos.add(i);
        }
      }
      this.respostas.push({ pergunta: -1, tipo: 1, codigo: 1 });
      this.palpiteAtual = null;
    }
    this.numero += 1;
    return this.proximaEtapa();
  }

  rejeitarPalpite() {
    return this.depoisDoPalpite();
  }

  /* "Perto" segue o mesmo caminho de "Não": risca o palpite e conta um número. */
  aproximar() {
    return this.depoisDoPalpite();
  }

  /* C0008i.m300a(): há comentário na pergunta 6-9 (f360e[0]), quando restam 2 a 4
     candidatos fortes ou na Q20, e na Q21. O texto é sempre o do primeiro grupo
     (121-130, 131-140, 141-150) ainda por mostrar, pela ordem, e não o do gatilho. */
  comentarioPendente(calc) {
    const n = this.numero;
    const f = calc.fortes.length;
    const v = this.comentariosVistos;
    const dispara = (n === this.alvoComentario && !v[0]) ||
      (((f < 5 && f > 1) || n === 20) && !v[1]) ||
      (n === 21 && !v[2]);
    if (!dispara) return null;
    const grupo = v.indexOf(false);
    v[grupo] = true;
    return grupo;
  }

  /* C0009j.m326b + m319a: o jogo acaba depois de Q30 (ou de 100 entradas); o
     palpite surge com 1 candidato forte, em Q20, Q24 e Q30 e, a partir de Q18,
     com 2 ou menos. */
  proximaEtapa() {
    if (this.numero > 30 || this.respostas.length >= 100) return { tipo: 'desistir' };
    const calc = this.calcular();
    this.numFortes = calc.fortes.length;

    const nFortes = this.numFortes;
    const horaDePalpitar =
      nFortes === 1 ||
      this.numero === 20 ||
      this.numero === 24 ||
      this.numero === 30 ||
      (this.numero >= 18 && nFortes <= 2);

    let etapa = null;
    if (horaDePalpitar) {
      etapa = this.criarPalpite(calc.melhorObj);
    } else {
      const pergunta = this.escolherPergunta(calc.fortes);
      if (pergunta === null) {
        etapa = this.criarPalpite(calc.melhorObj);   /* só se esgotassem as perguntas */
      } else {
        this.perguntaAtual = pergunta;
        etapa = { tipo: 'pergunta', pergunta: pergunta };
      }
    }
    this.comentario = this.comentarioPendente(calc);
    return etapa;
  }

}

/* Desvios deliberados ao original (desligados por omissão: o motor é fiel). */
Motor.OPCOES = { excluirMesmoNome: false };


if (typeof module !== 'undefined') module.exports = { Motor, CODIGOS, CATEGORIAS };

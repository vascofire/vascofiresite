/* Leitor de ficheiros MIDI (SMF formato 0 e 1).
   Devolve as notas em segundos, com canal, programa, volume, panorama e
   inflexão de tom, tal como o sintetizador do telemóvel as recebia. */

function lerMidi(bytes) {
  function u16(o) { return (bytes[o] << 8) | bytes[o + 1]; }
  function u32(o) {
    return ((bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3]) >>> 0;
  }
  function texto(id) {
    return String.fromCharCode(bytes[id], bytes[id + 1], bytes[id + 2], bytes[id + 3]);
  }
  function variavel(i, fim) {
    let v = 0;
    let c;
    let n = 0;
    do {
      if (i >= fim) return [0, i];
      c = bytes[i++];
      v = (v << 7) | (c & 127);
      n++;
    } while ((c & 128) && n < 5);
    return [v, i];
  }

  let p = 0;
  let divisao = 480;
  let formato = 0;
  const eventos = [];
  let ordem = 0;

  while (p + 8 <= bytes.length) {
    const id = texto(p);
    const len = u32(p + 4);
    const inicio = p + 8;
    const fim = Math.min(bytes.length, inicio + len);

    if (id === 'MThd' && len >= 6) {
      formato = u16(inicio);
      divisao = u16(inicio + 4) || 480;
    } else if (id === 'MTrk') {
      let i = inicio;
      let tick = 0;
      let status = 0;

      while (i < fim) {
        let delta;
        [delta, i] = variavel(i, fim);
        tick += delta;

        let byte = bytes[i];
        if (byte & 128) { status = byte; i++; } else { byte = status; }
        if (!status) break;

        if (status === 0xff) {
          const meta = bytes[i++];
          let l;
          [l, i] = variavel(i, fim);
          if (meta === 0x2f) {
            /* Fim de pista: é este o comprimento do ficheiro, e portanto o do ciclo. */
            eventos.push({ tick: tick, ordem: ordem++, prio: 5, tipo: 'fimPista' });
          }
          if (meta === 0x51 && l >= 3) {
            eventos.push({
              tick: tick, ordem: ordem++, prio: 0, tipo: 'tempo',
              valor: (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]
            });
          }
          i += l;
          continue;
        }
        if (status === 0xf0 || status === 0xf7) {
          let l;
          [l, i] = variavel(i, fim);
          i += l;
          continue;
        }

        const tipo = status & 0xf0;
        const canal = status & 0x0f;

        if (tipo === 0xc0 || tipo === 0xd0) {
          const d1 = bytes[i++];
          if (tipo === 0xc0) {
            eventos.push({ tick: tick, ordem: ordem++, prio: 1, tipo: 'programa', canal: canal, valor: d1 });
          }
          continue;
        }

        const d1 = bytes[i++];
        const d2 = bytes[i++];
        if (d2 === undefined) break;

        if (tipo === 0xb0) {
          eventos.push({ tick: tick, ordem: ordem++, prio: 2, tipo: 'controlo', canal: canal, controlo: d1, valor: d2 });
        } else if (tipo === 0xe0) {
          eventos.push({ tick: tick, ordem: ordem++, prio: 2, tipo: 'inflexao', canal: canal, valor: ((d2 << 7) | d1) - 8192 });
        } else if (tipo === 0x90 && d2 > 0) {
          eventos.push({ tick: tick, ordem: ordem++, prio: 4, tipo: 'nota', canal: canal, nota: d1, valor: d2 });
        } else if (tipo === 0x80 || tipo === 0x90) {
          eventos.push({ tick: tick, ordem: ordem++, prio: 3, tipo: 'fim', canal: canal, nota: d1 });
        }
      }
    }

    p = inicio + len;
  }

  eventos.sort(function (a, b) {
    return a.tick - b.tick || a.prio - b.prio || a.ordem - b.ordem;
  });

  const canais = [];
  for (let c = 0; c < 16; c++) {
    canais.push({ programa: 0, panorama: 64, volume: 100, expressao: 127, inflexao: 0, pedal: false, abertas: {}, suspensas: [] });
  }

  /* O canal 10 (índice 9) é sempre bateria no GM. */
  canais[9].programa = 128;

  const notas = [];
  let tick = 0;
  let segundos = 0;
  let tempo = 500000;
  let duracao = 0;
  let fimPista = 0;

  function fechar(canal, chave, quando, n) {
    const aberta = canal.abertas[chave];
    if (!aberta) return;
    delete canal.abertas[chave];
    const dur = Math.max(0.03, quando - aberta.quando);
    notas.push({
      t: aberta.quando,
      d: dur,
      n: n,
      v: aberta.valor / 127,
      ch: aberta.canal,
      prog: aberta.programa,
      pan: aberta.panorama,
      vol: (aberta.volume / 127) * (aberta.expressao / 127),
      bend: aberta.inflexao
    });
    if (aberta.quando + dur > duracao) duracao = aberta.quando + dur;
  }

  for (let e = 0; e < eventos.length; e++) {
    const ev = eventos[e];
    segundos += ((ev.tick - tick) * tempo) / divisao / 1000000;
    tick = ev.tick;
    const canal = canais[ev.canal];
    const chave = ev.nota;

    if (ev.tipo === 'tempo') {
      tempo = ev.valor;
    } else if (ev.tipo === 'fimPista') {
      if (segundos > fimPista) fimPista = segundos;
    } else if (!canal) {
      continue;
    } else if (ev.tipo === 'programa') {
      canal.programa = ev.valor;
    } else if (ev.tipo === 'controlo') {
      if (ev.controlo === 7) canal.volume = ev.valor;
      else if (ev.controlo === 10) canal.panorama = ev.valor;
      else if (ev.controlo === 11) canal.expressao = ev.valor;
      else if (ev.controlo === 64) {
        canal.pedal = ev.valor >= 64;
        if (!canal.pedal) {
          const pendentes = canal.suspensas;
          canal.suspensas = [];
          for (let s = 0; s < pendentes.length; s++) fechar(canal, pendentes[s].chave, segundos, pendentes[s].nota);
        }
      }
    } else if (ev.tipo === 'inflexao') {
      canal.inflexao = ev.valor;
    } else if (ev.tipo === 'nota') {
      if (canal.abertas[chave]) fechar(canal, chave, segundos, chave);
      canal.abertas[chave] = {
        quando: segundos,
        valor: ev.valor,
        canal: ev.canal,
        programa: canal.programa,
        panorama: canal.panorama,
        volume: canal.volume,
        expressao: canal.expressao,
        inflexao: canal.inflexao
      };
    } else if (ev.tipo === 'fim') {
      if (canal.pedal) {
        if (canal.abertas[chave]) {
          canal.suspensas.push({ chave: chave, nota: chave });
          delete canal.abertas[chave];
        }
      } else {
        fechar(canal, chave, segundos, chave);
      }
    }
  }

  notas.sort(function (a, b) { return a.t - b.t; });
  /* O ciclo tem o comprimento do ficheiro (fim de pista), como no original: nas
     músicas em ciclo coincide com o último note-off, por isso repete sem pausa. */
  return { notas: notas, duracao: Math.max(fimPista, duracao), duracaoNotas: duracao, formato: formato };
}

if (typeof module !== 'undefined') module.exports = { lerMidi: lerMidi };

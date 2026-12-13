/* Textos originais do 20Q: Mind Reader, extraídos do pacote português l5_0.
   Cada entrada indica o bloco de origem (l5_0) para auditoria. */

const T = {
  categorias: ['Animal', 'Vegetal', 'Mineral', 'Outro', 'Desconhecido'], // 89-93
  perguntaCategoria: 'Q1. É Animal, Vegetal, Mineral, Outro ou Desconhecido?', // 83
  pergunta: function (n, texto) { return 'Q' + n + '. ' + texto + '?'; }, // 85
  palpite: function (n, obj) { return 'Q' + n + '. Eu acho que é ' + obj + '?'; }, // 82
  sim: 'Sim', // 86
  nao: 'Não', // 87
  perto: 'Perto', // 88
  /* Etiquetas originais: Sim, Não, Provavelmente, Pouco provável, Irrelevante,
     Desconhecido (86-88, 94-96, 93). Para crianças, quatro delas passam a
     sinónimos mais simples; o código enviado ao motor é o mesmo. */
  respostas: ['Sim', 'Não', 'Acho que sim', 'Acho que não', 'Não importa', 'Não sei'],
  respostasOriginais: ['Sim', 'Não', 'Provavelmente', 'Pouco provável', 'Irrelevante', 'Desconhecido'],
  iniciar: 'A iniciar um jogo Classic 20P. Por favor, pensa numa palavra e responde às minhas perguntas.', // 109 (sem as teclas 2/8/5 do telemóvel)
  desconhecida: 'Os meus sensores indicam que a palavra que escolheste é demasiado desconhecida para ti, por isso, vamos começar um novo jogo, OK?', // 84

  /* Comentários durante as perguntas, nos três grupos de f361a (C0008i.m294q).
     Cada grupo aparece uma única vez, nos momentos definidos por m300a(). */
  pensar1: [
    'O teu cérebro não está concentrado, por favor, fecha os olhos e pensa MESMO na palavra.', // 121
    'Espero que não estejas a tentar enganar-me? Posso garantir-te que é inútil.', // 122
    'Já estou a ver qual é a palavra em que estás a pensar, mas ainda preciso de esclarecer umas dúvidas...', // 123
    'Ainda preciso de mais umas perguntas para descobrir esta...', // 124
    'A tua mente é uma peça interessante de engenharia genética. No entanto, é de fácil leitura.', // 125
    'Estás a esconder bem os teus pensamentos!', // 126
    'Estás a responder sinceramente às minhas perguntas?', // 127
    'Acho improvável que haja alguém que pense nisso...', // 128
    'Está a ser difícil ler a tua mente altamente desenvolvida...preciso de fazer mais umas perguntas.', // 129
    'Sabias que há pessoas que nem sequer ouviram falar naquilo em que estás a pensar?', // 130
  ],

  pensar2: [
    'Exame mental completo, está na hora de revelar os teus pensamentos secretos.', // 131
    'A minha taxa de sucesso sempre foi muito boa, graças a palavras fáceis como esta.', // 132
    'Já sei qual é a palavra, mas como tenho direito a 20 perguntas, vamos a mais umas...', // 133
    'Irei revelar o teu segredo em breve...espero que estejas preparado!', // 134
    'És esperto, mas eu sou ainda mais esperto!', // 135
    'A tua mente é como um livro aberto!', // 136
    'Esta é difícil de perceber, mas estou quase lá!', // 137
    'Os meus sensores indicam que a palavra que escolheste representa um desejo muito pessoal.', // 138
    'Ok, tem sido um prazer jogar, mas está a chegar a hora de eu revelar a palavra e ganhar.', // 139
    'Os teus amigos sabem que gostas de pensar em coisas destas?' // 140
  ],

  pensar3: [
    'Parece que me ganhaste, mas se responderes a mais umas perguntas, descobrirei a palavra de certeza.', // 141
    'Está a ser mais difícil do que o costume...', // 142
    'Já sei a resposta, mas como és um adversário digno quero continuar a jogar!', // 143
    'Tens uma inteligência acima da média humana - já alguma vez pensaste em tornar-te uma I.A?', // 144
    'Examinei a tua mente minuciosamente, mas ainda não estou a ver bem a resposta - estás a tentar enganar-me?', // 145
    'Está a ser difícil ler este pensamento acima da média humana.', // 146
    'Parabéns, conseguiste evitar que eu chegasse à resposta em 20 perguntas - mas acabarei por descobrir qual é...', // 147
    'Impressionante, humano - és mesmo bom!', // 148
    'E pensar que eu pensei que tu não pensavas pensamentos destes...mais uma coisa em que pensares.', // 149
    'Preciso de mais recursos para solucionar a palavra, vamos a mais umas perguntas.' // 150
  ],

  /* Comentários de vitória (151-170 selectos). */
  acerto: [
    'Isto foi tão fácil que até foi possível ler outros dos teus pensamentos durante o jogo...só sabes pensar em comida e sexo, humano?', // 163
    'Eu não consigo sentir prazer com a tua derrota - foi demasiado fácil.', // 164
    'Essa é uma das palavras que as pessoas acham sempre que eu nunca vou adivinhar. A tua taxa de insucesso tem sido 100%.', // 165
    'Não fiques triste, os humanos erram, as I.A.\'s é que não.', // 166
    'Estava um pouco confuso há bocado, mas no fim ganhei, como sempre.', // 167
    'Peço desculpa pela demora, estava a calcular outra coisa enquanto jogávamos...e ganhei na mesma!', // 168
    'Vá lá, já lia pensamentos assim tão fáceis nos anos 80!', // 169
    'Talvez tenhas um amigo que seja capaz de me ganhar?', // 170
    'E assim acaba, humano...não fiques triste, eu sou simplesmente bom demais!', // 161
    'As tuas ondas cerebrais foram analisadas com sucesso.' // 162
  ],

  /* Comentários de derrota (151-160). */
  falhou: [
    'Impossível! Tu ganhaste-me!', // 151
    'És mais esperto do que pareces, humano! Parabéns!', // 152
    'Os teus pensamentos estão bem protegidos contra a leitura mental. Bom trabalho!', // 153
    'Era demasiado embaraçoso para mim revelar a palavra em que estavas a pensar, por isso, tenho que admitir que ganhaste.', // 154
    'A minha base de dados não tem informação suficiente para identificar a tua palavra. Ganhaste!', // 155
    'Ganhaste...desta vez!', // 156
    'O que queres dizer com acabaram as perguntas? Pensei que podia fazer 40 perguntas! Quero uma desforra!', // 157
    'Tu ganhaste, humano - estava demasiado ocupado a ler os teus mais obscuros segredos para me concentrar na tua palavra patética.', // 158
    'Eu desisto - tens a certeza de que não inventaste a palavra em que estavas a pensar?', // 159
    'A tua mente conseguiu resistir ao meu exame mental básico. No próximo jogo usarei exames mais complexos, se estiveres preparado.' // 160
  ],


  /* Menu de pausa (9, 31, 15, 44, 46, 17, 52). */
  pausa: 'Pausa', // 9
  volume: 'Volume',
  reiniciar: 'Reiniciar',
  sair: 'Sair',
  confirmarReiniciar: 'Tens a certeza de que queres recomeçar este jogo?',
  confirmarSair: 'Tens a certeza de que queres sair do jogo e voltar ao menu principal?',
  simCurto: 'Sim',
  naoCurto: 'Não',
  som: 'Som', // 38
  jogarOutraVez: 'Reiniciar', // 44
  /* Primeira mensagem de fim de jogo (110 e 111 do original); depois usam-se as aleatórias. */
  primeiroAcerto: 'Esta unidade completou o exame ao teu cérebro e obteve a resposta correcta. Selecciona "Reiniciar" para jogares novamente ou "Menu" para voltares ao menu principal.', // 110
  primeiraDerrota: 'Esta unidade simula surpresa perante os teus talentos impressionantes. Se quiseres jogar novamente, selecciona "Reiniciar". Se quiseres voltar ao menu principal, selecciona "Menu".' // 111
};

if (typeof module !== 'undefined') module.exports = { T };

// Evento de demonstração da Página do evento (Figma 8515:120880) e da seleção de ingressos
// (Figma 8522:122498 e variantes). Troque pelos dados reais da API quando existirem.
import { asset } from '../components/home/ui.jsx'

export const EVENT_SLUG = 'o-estranho-mundo-de-jack'
export const EVENT_HREF = `/evento/${EVENT_SLUG}`

/**
 * Apresentação para stakeholders: só o evento O estranho mundo de Jack fica disponível.
 * Guns N’Roses e Kim Walker-Smith somem da busca e das seções, os banners deles não abrem nada
 * e o endereço deles abre o Jack. Para trazer de volta, troque para false.
 */
export const SOMENTE_JACK = true

export const SERVICE_FEE = 0.15 // Taxa de serviço Uhuu
export const INSTALLMENT_FEE = 0.03 // Teto da taxa de parcelamento (3x)
export const RESERVE_SECONDS = 15 * 60 // Reserva garantida por 15 min
export const SECTOR_LIMIT = 6 // Limite de ingressos por pedido em cada setor (modalidade individual)
/** Limite do setor: camarote é vendido inteiro, um por pedido em cada data. */
export const sectorLimit = (sector) => (sector?.kind === 'camarote' ? 1 : SECTOR_LIMIT)

export const COMBO_LIMIT = 4 // Máximo de unidades do mesmo combo por sessão

/**
 * Benefícios com código validador: confirmam o direito a uma tarifa (cliente Banrisul, Bradesco etc.).
 * Não são cupom de desconto. Cada ingresso com benefício tem o seu titular: a pessoa valida um código por
 * ingresso, na própria seleção, e pode usar o código de outro titular no ingresso seguinte.
 * Os campos variam por benefício (`fields`): o Banrisul pede só o código; o Bradesco pede código, nome,
 * e-mail e CPF. `codes` simula a validação; na integração real isso vem da API do parceiro.
 */
export const VALIDATORS = {
  banrisul: {
    id: 'banrisul',
    name: 'Cliente Banrisul',
    fields: ['code'],
    // CPF do titular (só números) ou código promocional
    codes: ['12345678909', '98765432100', 'BANRI2026', '627780', '636117', '506776'],
  },
  bradesco: {
    id: 'bradesco',
    name: 'Cliente Bradesco',
    fields: ['code', 'name', 'email', 'cpf'],
    codes: ['BRADESCO2026', 'BRAD10'],
  },
}

export const HOLDER_FIELDS = {
  code: { label: 'Código validador', placeholder: 'Digite o código', autoComplete: 'off' },
  name: { label: 'Nome completo', placeholder: 'Digite o nome completo', autoComplete: 'name' },
  email: { label: 'E-mail', placeholder: 'Digite o e-mail', autoComplete: 'email', type: 'email', inputMode: 'email' },
  cpf: { label: 'CPF', placeholder: '000.000.000-00', autoComplete: 'off', inputMode: 'numeric' },
}

const digits = (v = '') => v.replace(/\D/g, '')
export const normCode = (v = '') => v.toUpperCase().replace(/[^0-9A-Z]/g, '')
export function maskCpf(v = '') {
  const d = digits(v).slice(0, 11)
  return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}
export function cpfValid(v) {
  const d = digits(v)
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false
  const dv = (n) => {
    let s = 0
    for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i)
    return ((s * 10) % 11) % 10
  }
  return dv(9) === +d[9] && dv(10) === +d[10]
}

/**
 * Valida o titular de 1 ingresso com benefício. `used`: chaves de titulares já usados no pedido
 * (o mesmo código/CPF não vale para 2 ingressos). Devolve { errors } ou { holder }.
 */
export function checkHolder(validatorId, form, used = new Set()) {
  const v = VALIDATORS[validatorId]
  const errors = {}
  const code = normCode(form.code)
  if (!code) errors.code = 'Informe e valide o código para continuar.'
  if (v.fields.includes('name') && (form.name || '').trim().split(/\s+/).filter(Boolean).length < 2) errors.name = 'Informe o nome completo.'
  if (v.fields.includes('email') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((form.email || '').trim())) errors.email = 'Informe um e-mail válido.'
  if (v.fields.includes('cpf') && !cpfValid(form.cpf)) errors.cpf = 'Informe um CPF válido.'
  if (Object.keys(errors).length) return { errors }
  if (!v.codes.includes(code)) return { errors: { code: 'Código não reconhecido. Confira e tente novamente.' } }
  const key = `${v.id}:${v.fields.includes('cpf') ? digits(form.cpf) : code}`
  if (used.has(key)) return { errors: { [v.fields.includes('cpf') ? 'cpf' : 'code']: 'Este titular já foi usado em outro ingresso do pedido.' } }
  // Identificação curta do titular, mostrada no ingresso e no resumo
  const label = v.fields.includes('cpf')
    ? `${form.name.trim().split(/\s+/)[0]} · CPF final ${digits(form.cpf).slice(-4)}`
    : /^\d{11}$/.test(code)
      ? `CPF final ${code.slice(-4)}`
      : `Código ${code}`
  return { holder: { key, label, code, ...(v.fields.includes('cpf') && { name: form.name.trim(), email: form.email.trim(), cpf: digits(form.cpf) }) } }
}

const MON = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const DOW = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

const day = (d, extra = {}) => {
  const date = new Date(2026, 10, d)
  return {
    id: `2026-11-${String(d).padStart(2, '0')}`,
    kind: 'data',
    dow: DOW[date.getDay()],
    label: `${d} ${MON[10]}`,
    time: '20:30',
    mult: 1,
    ...extra,
  }
}

/** Sessões: passaporte + 10 datas. */
export const SESSIONS = [
  { id: 'passaporte', kind: 'passaporte', dow: 'Passaporte', label: '14–16 Nov', time: '3 dias', mult: 2.5 },
  day(14),
  day(15),
  day(17),
  day(18),
  day(20),
  day(21),
  day(22, { soldOut: true }),
  day(25),
  day(26),
  day(27),
]

export const sessionTitle = (s) => (s.kind === 'passaporte' ? `Passaporte ${s.label} (3 dias)` : `${s.label}, ${s.time}`)

/** Setores (Figma "Escolha onde você quer ficar"). kind: 'livre' = pista/sem assento, 'assento' = assento marcado. */
// info: o que o setor tem e cobre (ícone de informação ao lado do nome, pedido do diretor em 10/12)
export const SECTORS = [
  { id: 'pista-premium', name: 'Pista Premium', kind: 'livre', lot: 'LOTE 1', base: 195.5,
    info: ['Em pé, na frente do palco', 'Bares e banheiros exclusivos da pista', 'Entrada pelo Portão 2'],
    restriction: 'Não dá acesso às áreas cobertas' },
  { id: 'area-exclusiva', name: 'Área Exclusiva', kind: 'livre', lot: 'LOTE 1', base: 178,
    info: ['Em pé, logo atrás da Pista Premium', 'Área com cobertura parcial', 'Entrada pelo Portão 3'] },
  // Área VIP só aparece esgotada (antes havia também uma Área VIP à venda, o que confundia no teste)
  { id: 'area-vip', name: 'Área VIP', kind: 'livre', lot: 'LOTE 1', base: 184, soldOut: true },
  { id: 'cadeira-coberta', name: 'Cadeira Coberta', kind: 'assento', badge: 'Assento marcado', lot: 'LOTE 1', base: 391,
    info: ['Assento numerado, escolhido no mapa', 'Área coberta, protegida de chuva', 'Entrada pelo Portão 1'] },
  // Camarotes (subsetores): muitos camarotes ficam agrupados num só item que abre a lista (pedido de 10/12)
  ...[
    ['01', 2400], ['02', 2400], ['03', 2400, true], ['04', 2600], ['05', 2600], ['06', 3200], ['07', 3200, true], ['08', 3200],
  ].map(([n, base, soldOut]) => ({
    id: `camarote-${n}`, name: `Camarote ${n}`, kind: 'camarote', group: 'camarotes', lot: 'LOTE 1', base, soldOut, capacity: base >= 3200 ? 15 : 10,
  })),
]

/** Grupos de setores: aparecem como um item só, que abre a lista de subsetores. */
export const SECTOR_GROUPS = {
  camarotes: {
    id: 'camarotes',
    name: 'Camarotes',
    badge: 'Camarote fechado',
    desc: 'Valor por camarote, para o grupo todo',
    info: ['Espaço privativo para o seu grupo, com vista lateral do palco', 'Open bar de cerveja, refrigerante e água', 'Banheiro e entrada exclusivos (Portão 4)', 'O valor é do camarote inteiro, não por pessoa'],
  },
}

/** Tarifas disponíveis em todos os setores. */
export function faresFor(sector, session) {
  const full = sector.base * (session?.mult ?? 1)
  // Camarote: vende o espaço inteiro, numa tarifa só
  if (sector.kind === 'camarote') return [{ id: 'camarote', name: `Reservar ${sector.name}`, desc: `Valor do camarote inteiro, para até ${sector.capacity} pessoas`, price: full }]
  return [
    { id: 'inteira', name: 'Inteira', desc: 'Valor integral', price: full },
    { id: 'meia', name: 'Meia-entrada estudante', desc: 'Comprovação na entrada', price: full / 2 },
    { id: 'banrisul', name: 'Cliente Banrisul 50% OFF', desc: 'Cartão elegível · sujeito à validação', price: full / 2, validator: 'banrisul' },
    { id: 'bradesco', name: 'Cliente Bradesco 30% OFF', desc: 'Pede código, nome, e-mail e CPF do titular', price: full * 0.7, validator: 'bradesco' },
  ]
}

export const minFare = (sector, session) => Math.min(...faresFor(sector, session).map((f) => f.price))

/**
 * Combos (Figma 9828:108002 "Combo com setor"): cada combo pertence a um setor e já traz as
 * tarifas definidas (ex.: 3 inteiras, 1 meia e 1 cortesia), então o usuário não escolhe tarifa.
 * Em setor com assento marcado ele só escolhe os assentos no mapa.
 */
export const COMBO_FARES = { inteira: 'Inteira', meia: 'Meia-entrada', cortesia: 'Cortesia' }
const combo = (id, name, desc, sector, price, items) => ({ id, name, desc, sector, price, items, size: items.reduce((a, [, n]) => a + n, 0) })
export const COMBOS = [
  combo('conexoes-pista', 'Conexões', '5 ingressos, sendo 1 cortesia.', 'pista-premium', 391, [['inteira', 3], ['meia', 1], ['cortesia', 1]]),
  combo('amizade-especial', 'Amizade Especial', '5 ingressos, com 30% de desconto.', 'pista-premium', 391, [['inteira', 5]]),
  combo('amizade-premium', 'Amizade Premium', '5 ingressos, sendo 1 cortesia.', 'pista-premium', 391, [['inteira', 4], ['cortesia', 1]]),
  combo('conexoes-coberta', 'Conexões', '5 ingressos, sendo 1 cortesia.', 'cadeira-coberta', 391, [['inteira', 3], ['meia', 1], ['cortesia', 1]]),
  combo('amigos-coberta', 'Amigos', '5 ingressos, sendo 1 cortesia.', 'cadeira-coberta', 391, [['inteira', 4], ['cortesia', 1]]),
]
export const comboPrice = (c, session) => c.price * (session?.mult ?? 1)
/** Mesmo texto da lista de combos, sem o ponto final (ex.: "5 ingressos, sendo 1 cortesia"). */
export const comboDetail = (c) => c.desc.replace(/\.$/, '')
/** Composição de um pacote, com singular e plural por tarifa. */
export const comboItemsLabel = (c) => {
  const plurals = { inteira: 'inteiras', meia: 'meias-entradas', cortesia: 'cortesias' }
  const parts = c.items.map(([fare, count]) => `${count} ${count === 1 ? COMBO_FARES[fare].toLowerCase() : plurals[fare]}`)
  return new Intl.ListFormat('pt-BR').format(parts)
}

/** Mapa de assentos da Cadeira Coberta: fileiras A–D, 8 assentos cada. */
export const SEAT_ROWS = ['A', 'B', 'C', 'D'].map((r) => Array.from({ length: 8 }, (_, i) => `${r}${i + 1}`))

const OCCUPIED_BASE = ['A3', 'B2', 'B3', 'C4', 'D7']
/** Assentos ocupados variam um pouco por sessão para parecer real. */
export function occupiedFor(sessionId) {
  const n = [...(sessionId || '')].reduce((a, c) => a + c.charCodeAt(0), 0)
  const extra = SEAT_ROWS.flat().filter((_, i) => (i * 7 + n) % 11 === 0)
  return new Set([...OCCUPIED_BASE, ...extra])
}

export const EVENT = {
  slug: EVENT_SLUG,
  title: 'O estranho mundo de Jack de Tim Burton',
  // Dados de demonstração do clube vinculado ao evento.
  club: { pricePerTicket: 190 },
  period: '14/11/26 a 27/11/26',
  hero: asset('hero-2.png'),
  rangeLabel: '14 a 27 de novembro',
  about: {
    eyebrow: 'Sobre o espetáculo',
    title: 'Uma experiência criada para ocupar todo o estádio',
    paragraphs: [
      'O universo de Halloween Town ganha vida em uma montagem que combina música ao vivo, projeções e cenografia em grande escala. O público acompanha Jack Skellington, Sally e toda a turma em uma noite que mistura o clima sombrio e divertido do filme com a energia de um grande show.',
      'Com direção visual premiada, efeitos sincronizados e pulseiras de LED que conectam o público ao palco, o espetáculo foi concebido para ser vivido em conjunto. Os portões abrem às 18h e o show começa às 20h30.',
    ],
    /** Texto revelado pelo "Ver mais". */
    more: [
      'A trilha sonora é executada ao vivo por uma orquestra de 40 músicos, com arranjos inéditos para os temas mais conhecidos do filme. O palco central de 360° permite que todos os setores acompanhem as cenas de perto, e telões de alta definição mostram os detalhes dos bonecos e figurinos.',
      'Não é permitida a entrada com alimentos, bebidas, câmeras profissionais ou guarda-chuvas. Recomendamos chegar com antecedência para passar pela revista e encontrar seu setor com tranquilidade.',
    ],
    /** Informações práticas do evento (Figma 9720:324216): [rótulo, valor, detalhe] */
    credits: [
      ['Local', 'Estádio MorumBIS', 'Morumbi · São Paulo/SP'],
      ['Data e horário', '14 a 27 de novembro às 20h30', 'Abertura dos portões às 18h'],
      ['Estacionamento', 'Estacionamento no local', 'Pago à parte e sujeito à lotação'],
      ['Classificação etária', '16 anos', 'Menores somente acompanhados dos responsáveis'],
      ['Acessibilidade', 'Espaços e acessos adaptados', ''],
      ['Duração', 'Aproximadamente 2 horas', 'Sem intervalo'],
    ],
  },
  /** "Entenda os setores" (Figma 10379:64403): glossário; os 6 primeiros aparecem, o resto abre no "Ver mais". */
  sectorTerms: [
    ['Pista', 'Área em pé, geralmente sem lugar marcado.'],
    ['Mezanino', 'Piso elevado, com assentos ou espaço em pé, conforme o local.'],
    ['Camarote', 'Área reservada. Capacidade, mobiliário e serviços variam.'],
    ['Plateia e cadeiras', 'Área com assentos. Confira se há lugar marcado.'],
    ['Balcão nobre', 'Área elevada com assentos, conforme a configuração do teatro.'],
    ['Frisa', 'Grupos de assentos em áreas laterais ou em níveis do teatro.'],
    // Abertos no "Ver mais" (Figma 10444:192507)
    ['Galeria', 'Área lateral ou elevada. Posição e visibilidade variam.'],
    ['Frontstage', 'Área próxima ao palco, geralmente sem lugar marcado.'],
    ['Jirau', 'Área em nível elevado. Confira a localização no mapa.'],
    ['Suíte', 'Espaço reservado para um grupo, com capacidade indicada.'],
    ['Lounge', 'Área de experiência com os benefícios descritos na oferta.'],
    ['Rooftop e terraço', 'Área elevada. Open bar e outros serviços só quando indicados.'],
    ['Gold, VIP e Premium', 'Categorias especiais. Localização e benefícios variam.'],
    ['Espaço reduzido', 'Assento ou fileira com menos espaço, conforme o local.'],
    ['Banco extra', 'Assento adicional. Confira posição e regras de venda.'],
    ['Cadeirante e acompanhante', 'Espaços e lugares identificados no mapa de acessibilidade.'],
  ],
  /** "Compare os setores" (Figma 10145:90808): setor do protótipo e a característica; os 3 primeiros aparecem. */
  sectorCompare: [
    ['pista-premium', 'Em pé · próximo ao palco'],
    ['cadeira-coberta', 'Assento marcado · área coberta'],
    ['area-exclusiva', 'Em pé · lugar livre'],
    ['area-vip', 'Em pé · área reservada'],
  ],
  /** Blocos de texto da página do evento (Figma 10145:90808 e 10145:90822): [título, linhas do texto] */
  salesPoints: [
    ['Compra on-line · Uhuu.com', ['Compre pelo site oficial. A taxa de serviço e o total da compra são apresentados antes do pagamento. Confira os valores antes de concluir seu pedido.']],
    ['Bilheteria física · Estádio MorumBIS', ['Praça Roberto Gomes Pedrosa, 1 · Morumbi · São Paulo/SP.', 'Nos dias de evento, a partir das 10h. Compra na bilheteria sem taxa de serviço.']],
    ['Formas de pagamento', ['Consulte as opções disponíveis no pagamento on-line.'], ['Para a compra presencial, confirme os meios aceitos diretamente com a bilheteria.']],
  ],
  /** Mensagem pós-compra (texto livre do produtor no AppADM). */
  thankYou:
    'Obrigado por comprar com a gente! 🎉\nAgora é só se preparar e aproveitar o show. Mal podemos esperar para ver você em O estranho mundo de Jack de Tim Burton!\n\nBom show! 🤘',
  gallery: ['loc-g1.png', 'loc-g2.png', 'loc-g3.png', 'loc-g4.png'].map(asset),
  venue: {
    name: 'Estádio MorumBIS',
    city: 'São Paulo',
    address: 'Praça Roberto Gomes Pedrosa, 1, Morumbi, São Paulo, SP, CEP 05653-070',
    tip: 'A estação de metrô mais próxima é São Paulo–Morumbi, da Linha 4-Amarela. Programe a chegada considerando o trânsito e a abertura dos portões.',
  },
  /** Locais de retirada dos ingressos físicos (modalidade "Retirada na bilheteria") */
  pickup: [
    { id: 'p1', main: true, name: 'Bilheteria oficial · Estádio MorumBIS', street: 'Praça Roberto Gomes Pedrosa, 1', detail: 'Morumbi · São Paulo/SP · Nos dias de evento, a partir das 10h' },
    { id: 'p2', name: 'Ponto de retirada Uhuu · Shopping Eldorado', street: 'Av. Rebouças, 3970', detail: 'Pinheiros · São Paulo/SP · Seg. a sáb., das 10h às 22h' },
  ],
  faq: [
    {
      q: 'Política de meia-entrada e documentação',
      a: 'Estudantes, professores da rede pública, pessoas com deficiência e acompanhante, jovens de baixa renda e idosos têm direito à meia-entrada. Apresente documento com foto e comprovante válido na entrada.',
    },
    {
      q: 'Desconto para clientes de cartões parceiros',
      a: 'Clientes Banrisul têm 50% de desconto e clientes Bradesco, 30%. Ao escolher o ingresso com benefício, informe o código validador do titular (no Bradesco também nome, e-mail e CPF). Cada ingresso tem o seu titular: para levar outro, valide o código de outra pessoa que também seja cliente.',
    },
    {
      q: 'Acessibilidade física e áreas especiais',
      a: 'O estádio conta com rampas, elevadores e espaços reservados para pessoas com deficiência e mobilidade reduzida. Solicite atendimento na central de ajuda com antecedência.',
    },
    {
      q: 'Pontos de venda físicos e taxa de conveniência',
      a: 'As bilheterias do estádio abrem nos dias de evento a partir das 10h, sem taxa de serviço. Na compra on-line é cobrada a taxa de serviço Uhuu de 15%.',
    },
  ],
}

/** Linha de detalhe dos cards de setor: só o lote ("LOTE 1"), mesmo que o dado traga portão ou modalidade. */
export const lotLabel = (sector) => (sector.lot || '').split('·')[0].trim()

/* ------------------------------------------------------------------ */
/* Outros eventos com a mesma página                                   */
/* ------------------------------------------------------------------ */
// Mesma estrutura de datas, setores e preços do evento modelo; muda o conteúdo e, no Guns, a cortesia automática.
const BASE_EVENT = JSON.parse(JSON.stringify(EVENT))

export const GUNS_SLUG = 'guns-n-roses'
const GUNS = {
  slug: GUNS_SLUG,
  title: 'Guns N’Roses',
  hero: asset('hero-3.png'),
  heroPos: 'object-center', // celular: centraliza no globo (o logo não cabe inteiro na largura)
  /**
   * Cortesia automática (teste neste evento): a cada `every` ingressos no pedido, 1 sai como cortesia
   * (o de menor valor). Sem a escolha entre Ingresso e Pacote: os setores já vêm abertos.
   */
  autoCourtesy: { every: 5 },
  /** Assento marcado: escolhe os lugares no mapa primeiro e depois a tarifa de cada um (Figma 9802:105313). */
  seatsFirst: false, // teste com usuários: escolher assento e tarifa juntos no mapa foi mais fácil (igual ao Jack)
  about: {
    eyebrow: 'Sobre o show',
    title: 'Uma noite de rock para cantar do começo ao fim',
    paragraphs: [
      'O Guns N’ Roses volta ao Brasil com a turnê Because What You Want & What You Get Are Two Completely Different Things. Axl Rose, Slash e Duff McKagan sobem ao palco com um repertório de quase três horas, que passa pelos clássicos de Appetite for Destruction, Use Your Illusion e as músicas mais recentes da banda.',
      'Telões de alta definição, iluminação de estádio e um som pensado para todos os setores fazem de cada música um coro coletivo. Os portões abrem às 16h e o show principal começa às 20h30.',
    ],
    more: [
      'Sweet Child O’ Mine, November Rain, Paradise City e Welcome to the Jungle estão entre as músicas mais esperadas da noite. A abertura fica por conta de uma banda convidada, anunciada na semana do show.',
      'Não é permitida a entrada com alimentos, bebidas, câmeras profissionais ou guarda-chuvas. Recomendamos chegar com antecedência para passar pela revista e encontrar seu setor com tranquilidade.',
    ],
    credits: [
      ['Local', 'Mineirão', 'Pampulha · Belo Horizonte/MG'],
      ['Data e horário', '14 a 27 de novembro às 20h30', 'Abertura dos portões às 16h'],
      ['Estacionamento', 'Estacionamento no local', 'Pago à parte e sujeito à lotação'],
      ['Classificação etária', '16 anos', 'Menores somente acompanhados dos responsáveis'],
      ['Acessibilidade', 'Espaços e acessos adaptados', ''],
      ['Duração', 'Aproximadamente 3 horas', 'Com show de abertura'],
    ],
  },
  salesPoints: [
    ['Compra on-line · Uhuu.com', ['Compre pelo site oficial. A taxa de serviço e o total da compra são apresentados antes do pagamento. Confira os valores antes de concluir seu pedido.']],
    ['Bilheteria física · Mineirão', ['Av. Antônio Abrahão Caram, 1001 · Pampulha · Belo Horizonte/MG.', 'Nos dias de show, a partir das 10h. Compra na bilheteria sem taxa de serviço.']],
    ['Formas de pagamento', ['Consulte as opções disponíveis no pagamento on-line.'], ['Para a compra presencial, confirme os meios aceitos diretamente com a bilheteria.']],
  ],
  thankYou:
    'Obrigado por comprar com a gente! 🎸\nAgora é só aquecer a voz para Sweet Child O’ Mine. Nos vemos no Mineirão para o show do Guns N’ Roses!\n\nWelcome to the jungle! 🤘',
  venue: {
    name: 'Mineirão',
    city: 'Belo Horizonte',
    address: 'Av. Antônio Abrahão Caram, 1001, Pampulha, Belo Horizonte, MG, CEP 31275-000',
    tip: 'O Mineirão fica na região da Pampulha. Há linhas de ônibus especiais nos dias de show; programe a chegada considerando o trânsito e a abertura dos portões.',
  },
  pickup: [
    { id: 'p1', main: true, name: 'Bilheteria oficial · Mineirão', street: 'Av. Antônio Abrahão Caram, 1001', detail: 'Pampulha · Belo Horizonte/MG · Nos dias de show, a partir das 10h' },
    { id: 'p2', name: 'Ponto de retirada Uhuu · BH Shopping', street: 'Rodovia BR-356, 3049', detail: 'Belvedere · Belo Horizonte/MG · Seg. a sáb., das 10h às 22h' },
  ],
  faq: [
    BASE_EVENT.faq[0],
    BASE_EVENT.faq[1],
    {
      q: 'Cortesia: leve 5, pague 4',
      a: 'Neste show, a cada 5 ingressos no mesmo pedido, 1 deles sai de graça: o de menor valor, sem taxa de serviço. Não é um ingresso a mais; é um dos 5 que você escolheu. A cortesia é aplicada automaticamente no resumo do pedido.',
    },
    {
      q: 'Acessibilidade física e áreas especiais',
      a: 'O Mineirão conta com rampas, elevadores e espaços reservados para pessoas com deficiência e mobilidade reduzida. Solicite atendimento na central de ajuda com antecedência.',
    },
    {
      q: 'Pontos de venda físicos e taxa de conveniência',
      a: 'A bilheteria do Mineirão abre nos dias de show a partir das 10h, sem taxa de serviço. Na compra on-line é cobrada a taxa de serviço Uhuu de 15%.',
    },
  ],
}

export const KIM_SLUG = 'kim-walker-smith'
const KIM = {
  slug: KIM_SLUG,
  title: 'Kim Walker-Smith',
  hero: asset('hero-1.png'),
  heroMobile: asset('hero-1-mobile.png'), // celular: recorte próprio (o mesmo do banner da home)
  heroTitleInArt: true, // desktop: a arte já escreve "Kim Walker-Smith"; sem o título por cima
  /**
   * Desconto progressivo com duas regras (internamente; para o usuário é "Cortesia").
   * Só contam ingressos com a tarifa da regra. Cada ingresso entra em uma regra só; a divisão
   * entre as regras é a que dá mais cortesias (no empate, vale a primeira regra).
   * `free`: tarifa que sai de graça quando a regra fecha.
   */
  autoCourtesy: {
    rules: [
      { id: 'inteiras', need: { inteira: 5 }, free: 'inteira', title: 'Leve 5 inteiras, pague 4', desc: 'A cada 5 inteiras, 1 delas sai de graça.' },
      {
        id: 'inteiras-meia',
        need: { inteira: 2, meia: 1 },
        free: 'meia',
        title: 'Leve 2 inteiras e 1 meia, pague só as inteiras',
        desc: 'A cada 2 inteiras e 1 meia-entrada, a meia-entrada sai de graça.',
      },
    ],
  },
  seatsFirst: false,
  about: {
    eyebrow: 'Sobre o show',
    title: 'Uma noite de adoração para cantar junto',
    paragraphs: [
      'Kim Walker-Smith, uma das vozes mais conhecidas da música de adoração, chega ao Brasil com a turnê Worship Nights. No repertório estão as músicas que marcaram sua carreira com o Jesus Culture e os sucessos da carreira solo, como How He Loves, Show Me Your Glory e Fire Fall Down.',
      'Banda completa, coral convidado e momentos acústicos fazem da noite um grande encontro para cantar junto do começo ao fim. Os portões abrem às 18h e o show começa às 20h30.',
    ],
    more: [
      'Parte do repertório será cantada em português, em versões preparadas especialmente para a turnê. A abertura fica por conta de um ministério de louvor convidado, anunciado na semana do show.',
      'Não é permitida a entrada com alimentos, bebidas, câmeras profissionais ou guarda-chuvas. Recomendamos chegar com antecedência para passar pela revista e encontrar seu setor com tranquilidade.',
    ],
    credits: [
      ['Local', 'Auditório Araújo Vianna', 'Parque Farroupilha · Porto Alegre/RS'],
      ['Data e horário', '14 a 27 de novembro às 20h30', 'Abertura dos portões às 18h'],
      ['Estacionamento', 'Estacionamentos no entorno', 'Pagos à parte e sujeitos à lotação'],
      ['Classificação etária', 'Livre', 'Menores de 12 anos acompanhados dos responsáveis'],
      ['Acessibilidade', 'Espaços e acessos adaptados', ''],
      ['Duração', 'Aproximadamente 2 horas', 'Com abertura'],
    ],
  },
  salesPoints: [
    ['Compra on-line · Uhuu.com', ['Compre pelo site oficial. A taxa de serviço e o total da compra são apresentados antes do pagamento. Confira os valores antes de concluir seu pedido.']],
    ['Bilheteria física · Auditório Araújo Vianna', ['Av. Osvaldo Aranha, 685 · Bom Fim · Porto Alegre/RS.', 'Nos dias de show, a partir das 14h. Compra na bilheteria sem taxa de serviço.']],
    ['Formas de pagamento', ['Consulte as opções disponíveis no pagamento on-line.'], ['Para a compra presencial, confirme os meios aceitos diretamente com a bilheteria.']],
  ],
  thankYou:
    'Obrigado por comprar com a gente! 🙌\nAgora é só se preparar para uma noite de muito louvor. Nos vemos no Araújo Vianna para o show da Kim Walker-Smith!\n\nAté lá! 🎶',
  venue: {
    name: 'Auditório Araújo Vianna',
    city: 'Porto Alegre',
    address: 'Av. Osvaldo Aranha, 685, Bom Fim, Porto Alegre, RS, CEP 90035-191',
    tip: 'O auditório fica dentro do Parque Farroupilha (Redenção). Várias linhas de ônibus passam pela Av. Osvaldo Aranha; programe a chegada considerando o trânsito e a abertura dos portões.',
  },
  pickup: [
    { id: 'p1', main: true, name: 'Bilheteria oficial · Auditório Araújo Vianna', street: 'Av. Osvaldo Aranha, 685', detail: 'Bom Fim · Porto Alegre/RS · Nos dias de show, a partir das 14h' },
    { id: 'p2', name: 'Ponto de retirada Uhuu · Shopping Praia de Belas', street: 'Av. Praia de Belas, 1181', detail: 'Praia de Belas · Porto Alegre/RS · Seg. a sáb., das 10h às 22h' },
  ],
  faq: [
    BASE_EVENT.faq[0],
    BASE_EVENT.faq[1],
    {
      q: 'Cortesia: inteiras e meia-entrada',
      a: 'Neste show há duas cortesias, aplicadas automaticamente no resumo do pedido: a cada 5 inteiras, 1 delas sai de graça; e a cada 2 inteiras e 1 meia-entrada, a meia-entrada sai de graça. Cada ingresso conta para uma cortesia só, e o pedido sempre recebe a combinação com mais ingressos grátis. Não é um ingresso a mais; é um dos que você escolheu.',
    },
    {
      q: 'Acessibilidade física e áreas especiais',
      a: 'O Auditório Araújo Vianna conta com rampas e espaços reservados para pessoas com deficiência e mobilidade reduzida. Solicite atendimento na central de ajuda com antecedência.',
    },
    {
      q: 'Pontos de venda físicos e taxa de conveniência',
      a: 'A bilheteria do auditório abre nos dias de show a partir das 14h, sem taxa de serviço. Na compra on-line é cobrada a taxa de serviço Uhuu de 15%.',
    },
  ],
}

const EXTRA_EVENTS = SOMENTE_JACK ? {} : { [GUNS_SLUG]: GUNS, [KIM_SLUG]: KIM }

/** Troca o conteúdo do evento exibido (chamado pela página do evento ao abrir pelo endereço). */
export function setActiveEvent(slug) {
  const next = EXTRA_EVENTS[slug]
  if ((EVENT.slug === (next ? next.slug : BASE_EVENT.slug))) return
  for (const k of Object.keys(EVENT)) delete EVENT[k]
  Object.assign(EVENT, JSON.parse(JSON.stringify(BASE_EVENT)), next ? JSON.parse(JSON.stringify(next)) : {})
}

/**
 * Cortesia com regras por tarifa (Kim Walker-Smith). `counts`: ingressos por tarifa, ex. { inteira: 6, meia: 1 }.
 * Distribui os ingressos entre as regras para dar o máximo de cortesias; no empate, prefere a primeira regra.
 * Cada regra mostra o próprio progresso com os ingressos que sobraram (a mesma sobra aparece nas duas barras).
 */
export function courtesyRulesProgress(counts) {
  const rules = EVENT.autoCourtesy?.rules
  if (!rules) return null
  const times = (r, rem) => Math.min(...Object.entries(r.need).map(([f, n]) => Math.floor((rem[f] || 0) / n)))
  const use = (r, rem, k) => {
    const next = { ...rem }
    for (const [f, n] of Object.entries(r.need)) next[f] = (next[f] || 0) - n * k
    return next
  }
  // Busca exaustiva (poucas regras e poucos ingressos): melhor total de cortesias a partir da regra i
  const best = (i, rem) => {
    if (i === rules.length) return { total: 0, wins: [], rem }
    let pick = null
    for (let k = times(rules[i], rem); k >= 0; k--) {
      const r = best(i + 1, use(rules[i], rem, k))
      if (!pick || r.total + k > pick.total) pick = { total: r.total + k, wins: [k, ...r.wins], rem: r.rem }
    }
    return pick
  }
  const { total, wins, rem } = best(0, counts)
  return {
    won: total,
    rules: rules.map((r, i) => {
      const filled = Object.fromEntries(Object.entries(r.need).map(([f, n]) => [f, Math.min(rem[f] || 0, n)]))
      const missing = Object.fromEntries(Object.entries(r.need).map(([f, n]) => [f, n - filled[f]]))
      return { ...r, won: wins[i], filled, missing, size: Object.values(r.need).reduce((a, n) => a + n, 0) }
    }),
  }
}

/** Cortesia automática: quantos ingressos faltam para a próxima e quantas já foram ganhas. */
export function courtesyProgress(count) {
  const every = EVENT.autoCourtesy?.every
  if (!every) return null
  const won = Math.floor(count / every)
  return { every, won, missing: every - (count % every) }
}

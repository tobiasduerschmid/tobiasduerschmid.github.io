import { attachment, behavior, call, callProtocol, channel, claim, device, example, leg, member, offer, when } from './example-constructors.mjs';

const peers = example('field-peers', 'Field stations · peers exchange readings', {
  styleClaims: [claim('peer-to-peer', { peer: ['north', 'south'] })],
  types: [
    behavior('Station', { start: 'Poll', query: 'Question', receive: 'Answer' },
      { ask: 'Question', answer: 'Answer', synchronized: 'Reading' }, [
        when('start', ['ask']), when('query', ['answer'], { durationMs: 3 }), when('receive', ['synchronized']),
      ]),
  ],
  hosts: [device('North'), device('South')],
  networkLinks: [{ id: 'field-radio', from: 'North', to: 'South', bidirectional: true, bandwidthMbps: 100, latencyMs: 1 }],
  eventSizes: { Question: 12500, Answer: 12500 },
  instances: [member('north', 'Station', 'North'), member('south', 'Station', 'South')],
  connectorTypes: [callProtocol('Exchange', 'Question', 'Answer', { blocking: false })],
  connectorInstances: [
    call('ask-south', 'Exchange', 'north.ask', 'south.query', 'south.answer', 'north.receive'),
    call('ask-north', 'Exchange', 'south.ask', 'north.query', 'north.answer', 'south.receive'),
  ],
  workloads: [offer('north-query', 'north.start', 'north.synchronized', 0, 12), offer('south-query', 'south.start', 'south.synchronized', 1, 12)],
});

const directory = example('directory-service', 'Ticket service · look up, bind, invoke', {
  styleClaims: [
    claim('service-oriented', { client: ['client'], registry: ['directory'], provider: ['boxOffice'] }),
    claim('client-server', { client: ['client'], server: ['directory', 'boxOffice'] }),
    claim('call-return', { caller: ['client'], callee: ['directory', 'boxOffice'] }),
  ],
  types: [
    behavior('TicketClient', { reserve: 'Reservation', bind: 'Address', result: 'Ticket' },
      { lookup: 'Lookup', invoke: 'Reservation', received: 'Ticket' }, [
        when('reserve', ['lookup']), when('bind', ['invoke']), when('result', ['received']),
      ]),
    behavior('Directory', { lookup: 'Lookup', withdraw: 'Withdraw' }, { address: 'Address', removed: 'Removed' }, [
      when('lookup', ['address'], { state: 'Listed', durationMs: 2 }),
      when('lookup', [], { state: 'Withdrawn', durationMs: 2 }),
      when('withdraw', ['removed'], { nextState: 'Withdrawn' }),
    ], ['Listed', 'Withdrawn']),
    behavior('TicketProvider', { book: 'Reservation' }, { ticket: 'Ticket' }, [when('book', ['ticket'], { durationMs: 4 })]),
  ],
  instances: [member('client', 'TicketClient'), member('directory', 'Directory'), member('boxOffice', 'TicketProvider')],
  connectorTypes: [callProtocol('FindBoxOffice', 'Lookup', 'Address'), callProtocol('BookTicket', 'Reservation', 'Ticket')],
  connectorInstances: [call('discovery', 'FindBoxOffice', 'client.lookup', 'directory.lookup', 'directory.address', 'client.bind'),
    call('invocation', 'BookTicket', 'client.invoke', 'boxOffice.book', 'boxOffice.ticket', 'client.result')],
  workloads: [offer('reservation', 'client.reserve', 'client.received', 0, 10),
    offer('delist', 'directory.withdraw', 'directory.removed', 8, 2),
    offer('after-withdrawal', 'client.reserve', 'client.received', 10, 25)],
});

const prints = example('print-broker', 'Print bureau · broker and competing consumers', {
  styleClaims: [
    claim('asynchronous-messaging', { producer: ['broker'], queue: ['ready-printers'], consumer: ['east', 'west'] }),
    claim('brokered-worker', { producer: ['desk'], broker: ['broker'], worker: ['east', 'west'] }),
    claim('broker', { client: ['desk'], broker: ['broker'], service: ['east', 'west'] }),
  ],
  types: [
    behavior('PrintDesk', { submit: 'Print' }, { order: 'Print' }, [when('submit', ['order'])]),
    behavior('Spooler', { receive: 'Print' }, { send: 'Print' }, [when('receive', ['send'])]),
    behavior('Printer', { print: 'Print' }, { printed: 'Poster' }, [when('print', ['printed'], { durationMs: 5 })]),
    behavior('PosterWall', { post: 'Poster' }, { posted: 'Displayed' }, [when('post', ['posted'])]),
  ],
  instances: [member('desk', 'PrintDesk'), member('broker', 'Spooler'),
    { ...member('east', 'Printer'), queue: 0 }, { ...member('west', 'Printer'), queue: 0 }, member('wall', 'PosterWall')],
  connections: [leg('submit-job', 'desk.order', 'broker.receive'),
    leg('hang-east', 'east.printed', 'wall.post'), leg('hang-west', 'west.printed', 'wall.post')],
  connectorTypes: [channel('PrintQueue', 'competing-queue', 'Print', 'spool', 'printer', { capacity: 2, retryMs: 2 })],
  connectorInstances: [{ id: 'ready-printers', type: 'PrintQueue', attachments: [attachment('spool', 'broker.send'),
    attachment('printer', 'east.print'), attachment('printer', 'west.print')] }],
  workloads: [{ ...offer('prints', 'desk.submit', 'wall.posted', 0, 12), schedule: 'periodic', intervalMs: 1, untilMs: 3,
    assertions: [{ output: 'wall.posted', count: 1 }] }],
});

const receiveData = callProtocol('ReceiveData', 'Master', 'Receipt');
const rendezvous = example('receipt-rendezvous', 'Recording desk · rendezvous on receipt', {
  types: [
    behavior('MasterSender', { send: 'Send', ready: 'Ready', receipt: 'Receipt' },
      { offer: 'Offer', payload: 'Master', continued: 'Resumed' }, [
        when('send', ['offer']), when('ready', ['payload', 'continued']), when('receipt'),
      ]),
    behavior('ReceivingDesk', { previous: 'EarlierWork', reserve: 'Offer', take: 'Master' },
      { available: 'Available', ready: 'Ready', received: 'Receipt', archive: 'Master' }, [
        when('previous', ['available'], { durationMs: 6 }), when('reserve', ['ready']),
        when('take', ['archive', 'received'], { durationMs: 1 }),
      ]),
    behavior('ArchiveWorker', { copy: 'Master' }, { finished: 'Archived' }, [when('copy', ['finished'], { durationMs: 10 })]),
  ],
  instances: [member('sender', 'MasterSender'), { ...member('receiver', 'ReceivingDesk'), queue: 1 }, member('worker', 'ArchiveWorker')],
  connectorTypes: [callProtocol('WaitForReceiver', 'Offer', 'Ready'), { ...receiveData, settings: { ...receiveData.settings, replyDelayMs: 1 } }],
  connectorInstances: [
    call('request-ready', 'WaitForReceiver', 'sender.offer', 'receiver.reserve', 'receiver.ready', 'sender.ready'),
    call('deliver-master', 'ReceiveData', 'sender.payload', 'receiver.take', 'receiver.received', 'sender.receipt'),
  ],
  connections: [leg('archive-later', 'receiver.archive', 'worker.copy')],
  workloads: [offer('earlier-work', 'receiver.previous', 'receiver.available', 0, 10),
    { ...offer('master', 'sender.send', 'sender.continued', 1, 12), observations: [
      { id: 'receipt', output: 'receiver.received' }, { id: 'archive', output: 'worker.finished', deadlineMs: 20 },
    ] }],
});

const lockers = example('coat-check', 'Coat check · two objects with private state', {
  styleClaims: [claim('object-oriented', { client: ['desk'], object: ['amber', 'blue'] })],
  types: [
    behavior('Attendant', { deposit: 'Claim', collect: 'Claim', checkOther: 'Claim' },
      { store: 'Claim', retrieve: 'Claim', other: 'Claim' }, [
        when('deposit', ['store']), when('collect', ['retrieve']), when('checkOther', ['other']),
      ]),
    behavior('Locker', { put: 'Claim', take: 'Claim' }, { stored: 'Receipt', released: 'Coat', empty: 'Empty', full: 'Full' }, [
      when('put', ['stored'], { state: 'Empty', nextState: 'Occupied', durationMs: 1 }),
      when('put', ['full'], { state: 'Occupied', durationMs: 1 }),
      when('take', ['released'], { state: 'Occupied', nextState: 'Empty', durationMs: 1 }),
      when('take', ['empty'], { state: 'Empty', durationMs: 1 }),
    ], ['Empty', 'Occupied']),
  ],
  instances: [member('desk', 'Attendant'), member('amber', 'Locker'), member('blue', 'Locker')],
  connections: [leg('deposit', 'desk.store', 'amber.put', 'call'), leg('retrieve', 'desk.retrieve', 'amber.take', 'call'),
    leg('other-locker', 'desk.other', 'blue.take', 'call')],
  workloads: [offer('deposit', 'desk.deposit', 'amber.stored', 0, 2), offer('other-locker', 'desk.checkOther', 'blue.empty', 1, 2),
    offer('fetch', 'desk.collect', 'amber.released', 4, 2), offer('fetch-again', 'desk.collect', 'amber.empty', 6, 2)],
});

const tiers = example('three-tier-catalogue', 'Museum search · three physical tiers', {
  styleClaims: [
    claim('n-tier', { presentation: ['page'], application: ['application'], data: ['data'] }),
    claim('physical-tiers', { presentation: ['page'], application: ['application'], data: ['data'] }),
    claim('layered', { presentation: ['page'], application: ['application'], data: ['data'] }),
    claim('main-subroutine', { main: ['page'], subroutine: ['application', 'data'] }),
  ],
  types: [
    behavior('SearchPage', { submit: 'Search', receive: 'Representation' }, { query: 'Query', rendered: 'Page' }, [
      when('submit', ['query']), when('receive', ['rendered']),
    ]),
    behavior('CatalogueService', { search: 'Query', row: 'Result' }, { read: 'Key', represented: 'Representation' }, [
      when('search', ['read']), when('row', ['represented']),
    ]),
    behavior('CollectionIndex', { read: 'Key' }, { found: 'Result' }, [when('read', ['found'], { durationMs: 3 })]),
  ],
  hosts: ['Lobby', 'Services', 'Collections'].map(id => device(id, 1)),
  networkLinks: [
    { id: 'front', from: 'Lobby', to: 'Services', bidirectional: true, latencyMs: 1, bandwidthMbps: 1 },
    { id: 'back', from: 'Services', to: 'Collections', bidirectional: true, latencyMs: 1, bandwidthMbps: 1 },
  ],
  eventSizes: { Query: 125, Representation: 125, Key: 125, Result: 125 },
  instances: [member('page', 'SearchPage', 'Lobby'), member('application', 'CatalogueService', 'Services'),
    member('data', 'CollectionIndex', 'Collections')],
  connectorTypes: [callProtocol('CatalogueLookup', 'Query', 'Representation'), callProtocol('IndexLookup', 'Key', 'Result')],
  connectorInstances: [call('catalogue', 'CatalogueLookup', 'page.query', 'application.search', 'application.represented', 'page.receive'),
    call('index', 'IndexLookup', 'application.read', 'data.read', 'data.found', 'application.row')],
  workloads: [offer('lookup', 'page.submit', 'page.rendered', 0, 15)],
});

export const serviceExamples = [peers, directory, prints, rendezvous, lockers, tiers];

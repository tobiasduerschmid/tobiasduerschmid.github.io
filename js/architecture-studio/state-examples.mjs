import { attachment, behavior, callProtocol, channel, claim, device, example, leg, member, offer, when } from './example-constructors.mjs';

const greenhouse = example('greenhouse-control', 'Greenhouse · sampled feedback and edge telemetry', {
  styleClaims: [
    claim('process-control', { sensor: ['sensor'], controller: ['controller'], actuator: ['actuator'], plant: ['plant'] }),
    claim('industrial-edge', { sensor: ['sensor'], edge: ['controller'], cloud: ['log'], actuator: ['actuator'] }),
  ],
  types: [
    behavior('MoistureSensor', { tick: 'Clock', dry: 'Dry', wet: 'Wet' }, { read: 'Sample', low: 'Dry', normal: 'Wet' }, [
      when('tick', ['read']), when('dry', ['low']), when('wet', ['normal']),
    ]),
    behavior('GrowingBed', { measure: 'Sample', mist: 'Water', evaporate: 'Timer' }, { dry: 'Dry', wet: 'Wet', watered: 'Applied' }, [
      when('measure', ['dry'], { state: 'Dry' }), when('measure', ['wet'], { state: 'Wet' }),
      when('mist', ['watered'], { nextState: 'Wet', timers: [{ input: 'evaporate', delayMs: 12 }] }),
      when('evaporate', [], { nextState: 'Dry' }),
    ], ['Dry', 'Wet']),
    behavior('EdgeController', { low: 'Dry', normal: 'Wet' }, { open: 'Open', reading: 'Reading' }, [
      when('low', ['open', 'reading'], { durationMs: 1 }), when('normal', ['reading'], { durationMs: 1 }),
    ]),
    behavior('Valve', { open: 'Open' }, { water: 'Water' }, [when('open', ['water'], { durationMs: 1 })]),
    behavior('ReadingLog', { record: 'Reading' }, { stored: 'Stored' }, [when('record', ['stored'], { durationMs: 2 })]),
  ],
  hosts: [device('Greenhouse'), device('Cloud')],
  networkLinks: [{ id: 'monitoring-uplink', from: 'Greenhouse', to: 'Cloud', latencyMs: 5, bandwidthMbps: 1 }],
  eventSizes: { Reading: 125 },
  instances: [member('sensor', 'MoistureSensor', 'Greenhouse'), member('plant', 'GrowingBed', 'Greenhouse'),
    member('controller', 'EdgeController', 'Greenhouse'), member('actuator', 'Valve', 'Greenhouse'), member('log', 'ReadingLog', 'Cloud')],
  connections: [leg('sample', 'sensor.read', 'plant.measure'), leg('dry-reading', 'plant.dry', 'sensor.dry'),
    leg('wet-reading', 'plant.wet', 'sensor.wet'), leg('report-low', 'sensor.low', 'controller.low'),
    leg('report-normal', 'sensor.normal', 'controller.normal'), leg('mist-command', 'controller.open', 'actuator.open'),
    leg('apply-water', 'actuator.water', 'plant.mist'), leg('publish-reading', 'controller.reading', 'log.record')],
  workloads: [{ ...offer('samples', 'sensor.tick', 'log.stored', 0, 15), schedule: 'periodic', intervalMs: 10, untilMs: 40,
    observations: [{ id: 'decided', output: 'controller.reading', deadlineMs: 2 }] }],
});

const blackboard = example('paper-attribution', 'Paper attribution · blackboard knowledge sources', {
  styleClaims: [
    claim('blackboard', { board: ['board'], knowledgeSource: ['watermark', 'cataloguer'] }),
    claim('data-triggered', { store: ['board'], rule: ['watermark', 'cataloguer'] }),
  ],
  types: [
    behavior('EvidenceBoard', { submit: 'Sheet', watermark: 'Mark', candidate: 'Candidate' },
      { sheetFact: 'Evidence', markFact: 'Evidence', attributed: 'Attribution' }, [
        when('submit', ['sheetFact'], { state: 'Empty', nextState: 'SheetPosted' }),
        when('watermark', ['markFact'], { state: 'SheetPosted', nextState: 'MarkPosted' }),
        when('candidate', ['attributed'], { state: 'MarkPosted', nextState: 'Attributed' }),
      ], ['Empty', 'SheetPosted', 'MarkPosted', 'Attributed']),
    behavior('WatermarkExpert', { examine: 'Evidence' }, { found: 'Mark' }, [when('examine', ['found'], { durationMs: 2 })]),
    behavior('CatalogueExpert', { identify: 'Evidence' }, { match: 'Candidate' }, [when('identify', ['match'], { durationMs: 3 })]),
  ],
  instances: [member('board', 'EvidenceBoard'), member('watermark', 'WatermarkExpert'), member('cataloguer', 'CatalogueExpert')],
  connectorTypes: [channel('FactNotice', 'broadcast', 'Evidence', 'board', 'listener')],
  connectorInstances: [
    { id: 'sheets', type: 'FactNotice', attachments: [attachment('board', 'board.sheetFact'), attachment('listener', 'watermark.examine')] },
    { id: 'marks', type: 'FactNotice', attachments: [attachment('board', 'board.markFact'), attachment('listener', 'cataloguer.identify')] },
  ],
  connections: [leg('post-mark', 'watermark.found', 'board.watermark'), leg('post-candidate', 'cataloguer.match', 'board.candidate')],
  workloads: [offer('sheet', 'board.submit', 'board.attributed', 0, 10)],
});

const register = example('door-register', 'Venue sign · shared door-status register', {
  styleClaims: [claim('shared-variables', { writer: ['desk'], reader: ['sign'], store: ['flag'] })],
  types: [
    behavior('DoorDesk', { set: 'Command' }, { write: 'Command' }, [when('set', ['write'])]),
    behavior('StatusRegister', { write: 'Command', get: 'Lookup' }, { acknowledged: 'Set', open: 'DoorOpen', closed: 'DoorClosed' }, [
      when('write', ['acknowledged'], { requestClass: 'unlock', nextState: 'Open' }),
      when('write', ['acknowledged'], { requestClass: 'lock', nextState: 'Closed' }),
      when('get', ['open'], { state: 'Open' }), when('get', ['closed'], { state: 'Closed' }),
    ], ['Closed', 'Open']),
    behavior('DoorSign', { refresh: 'Clock', opened: 'DoorOpen', closed: 'DoorClosed' }, { read: 'Lookup', enter: 'Enter', wait: 'Wait' }, [
      when('refresh', ['read']), when('opened', ['enter']), when('closed', ['wait']),
    ]),
  ],
  instances: [member('desk', 'DoorDesk'), member('sign', 'DoorSign'), member('flag', 'StatusRegister')],
  connections: [leg('write-flag', 'desk.write', 'flag.write'), leg('read-flag', 'sign.read', 'flag.get'),
    leg('return-open', 'flag.open', 'sign.opened'), leg('return-closed', 'flag.closed', 'sign.closed')],
  workloads: [offer('before', 'sign.refresh', 'sign.wait', 0, 1),
    offer('open-doors', 'desk.set', 'flag.acknowledged', 2, 1, 'unlock'),
    offer('after-open', 'sign.refresh', 'sign.enter', 3, 1),
    offer('close-doors', 'desk.set', 'flag.acknowledged', 5, 1, 'lock'),
    offer('after-close', 'sign.refresh', 'sign.wait', 6, 1)],
});

const mvc = example('exhibit-mvc', 'Exhibit schedule · two views of one model', {
  styleClaims: [
    claim('model-view-controller', { controller: ['controller'], model: ['model'], view: ['wall', 'program'] }),
    claim('implicit-invocation', { announcer: ['model'], handler: ['wall', 'program'] }),
  ],
  types: [
    behavior('ScheduleController', { move: 'Edit' }, { update: 'Edit' }, [when('move', ['update'])]),
    behavior('ScheduleModel', { apply: 'Edit', lookup: 'Query' }, { changed: 'Change', snapshot: 'Schedule' }, [
      when('apply', ['changed'], { durationMs: 1, nextState: 'Published' }),
      when('lookup', ['snapshot'], { state: 'Published', durationMs: 1 }),
    ], ['Draft', 'Published']),
    behavior('ScheduleView', { refresh: 'Change', receive: 'Schedule' }, { query: 'Query', rendered: 'Rendering' }, [
      when('refresh', ['query']), when('receive', ['rendered']),
    ]),
  ],
  instances: [member('controller', 'ScheduleController'), member('model', 'ScheduleModel'),
    member('wall', 'ScheduleView'), member('program', 'ScheduleView')],
  connections: [leg('apply-edit', 'controller.update', 'model.apply')],
  connectorTypes: [channel('ViewRegistration', 'publish-subscribe', 'Change', 'model', 'view'), callProtocol('ReadSchedule', 'Query', 'Schedule')],
  connectorInstances: [
    { id: 'changes', type: 'ViewRegistration', attachments: [attachment('model', 'model.changed'),
      attachment('view', 'wall.refresh'), attachment('view', 'program.refresh')] },
    { id: 'read', type: 'ReadSchedule',
      attachments: [attachment('caller', 'wall.query'), attachment('return', 'wall.receive'),
        attachment('caller', 'program.query'), attachment('return', 'program.receive'),
        attachment('callee', 'model.lookup'), attachment('response', 'model.snapshot')] },
  ],
  workloads: [{ ...offer('edit', 'controller.move', 'program.rendered', 0, 5), assertions: [{ output: 'wall.rendered', count: 1 }] }],
});

export const stateExamples = [greenhouse, blackboard, register, mvc];

import { behavior, call, callProtocol, claim, device, example, leg, member, offer, when } from './example-constructors.mjs';

const classifier = example('field-classifier', 'Wildlife recorder · model release and edge fallback', {
  types: [
    behavior('TrainingJob', { fit: 'TrainingSet' }, { candidate: 'Model' }, [when('fit', ['candidate'], { durationMs: 4 })]),
    behavior('HeldOutEvaluation', { test: 'Model' }, { approved: 'Model', rejected: 'Decision' }, [
      when('test', ['approved'], { requestClass: 'heldout-pass', durationMs: 3 }),
      when('test', ['rejected'], { requestClass: 'heldout-fail', durationMs: 3 }),
    ]),
    behavior('FieldRecorder', { update: 'Model', classify: 'Photo', receive: 'Label' },
      { installed: 'Release', refer: 'Photo', localAnswer: 'Label', fallbackAnswer: 'Label', classified: 'Result' }, [
        when('update', ['installed'], { nextState: 'Ready' }),
        when('classify', ['refer'], { state: 'Uninstalled' }),
        when('classify', ['localAnswer', 'classified'], { state: 'Ready', requestClass: 'clear', durationMs: 2 }),
        when('classify', ['refer'], { state: 'Ready', requestClass: 'uncertain', durationMs: 2 }),
        when('receive', ['fallbackAnswer', 'classified']),
      ], ['Uninstalled', 'Ready']),
    behavior('RemoteClassifier', { infer: 'Photo' }, { answer: 'Label' }, [when('infer', ['answer'], { durationMs: 8 })]),
  ],
  hosts: [device('Field'), device('ResearchLab')],
  networkLinks: [{ id: 'radio', from: 'Field', to: 'ResearchLab', bidirectional: true, bandwidthMbps: 1, latencyMs: 2 }],
  eventSizes: { Model: 1000, Photo: 250, Label: 125 },
  instances: [member('trainer', 'TrainingJob', 'ResearchLab'), member('evaluator', 'HeldOutEvaluation', 'ResearchLab'),
    member('edge', 'FieldRecorder', 'Field'), member('cloud', 'RemoteClassifier', 'ResearchLab')],
  connections: [leg('evaluate', 'trainer.candidate', 'evaluator.test'), leg('release', 'evaluator.approved', 'edge.update')],
  connectorTypes: [callProtocol('Fallback', 'Photo', 'Label', { blocking: false, timeoutMs: 40 })],
  connectorInstances: [call('classify-remotely', 'Fallback', 'edge.refer', 'cloud.infer', 'cloud.answer', 'edge.receive')],
  workloads: [offer('training', 'trainer.fit', 'edge.installed', 0, 25, 'heldout-pass'),
    offer('before-update', 'edge.classify', 'edge.classified', 0, 30, 'clear'),
    offer('clear-photo', 'edge.classify', 'edge.classified', 25, 30, 'clear'),
    offer('uncertain-photo', 'edge.classify', 'edge.classified', 30, 30, 'uncertain')],
}, 80);

const policy = example('access-gateway', 'Collection records · permitted and refused reads', {
  types: [
    behavior('ReadingRoom', { query: 'Lookup' }, { read: 'ApprovedLookup', denied: 'Refusal' }, [
      when('query', ['read'], { requestClass: 'curator', durationMs: 1 }),
      when('query', ['denied'], { durationMs: 1 }),
    ]),
    behavior('ProvenanceStore', { lookup: 'ApprovedLookup' }, { read: 'Record' }, [when('lookup', ['read'], { durationMs: 2 })]),
  ],
  instances: [member('gateway', 'ReadingRoom'), member('store', 'ProvenanceStore')],
  connections: [leg('permitted-read', 'gateway.read', 'store.lookup')],
  workloads: [offer('curator', 'gateway.query', 'store.read', 0, 5, 'curator'),
    { ...offer('visitor', 'gateway.query', 'gateway.denied', 5, 5, 'visitor'), assertions: [{ output: 'store.read', count: 0 }] },
  ].map(workload => ({ ...workload, observations: [
    { id: 'permitted', output: 'store.read', requestClasses: ['curator'], deadlineMs: 5 },
    { id: 'refused', output: 'gateway.denied', requestClasses: ['visitor'], deadlineMs: 5 },
  ] })),
});

const programme = example('collection-resource', 'Daily programme · resource and legacy adapter', {
  types: [
    behavior('PosterPrinterAdapter', { print: 'PrintPoster' }, { put: 'Representation' }, [when('print', ['put'])]),
    behavior('ProgrammeClient', { view: 'View' }, { get: 'Get' }, [when('view', ['get'])]),
    behavior('DailyProgramme', { put: 'Representation', get: 'Get' },
      { changed: 'Revision', stored: 'Stored', absent: 'Missing', present: 'Representation' }, [
        when('put', ['changed', 'stored'], { state: 'Draft', nextState: 'Published' }),
        when('put', ['stored'], { state: 'Published' }),
        when('get', ['present'], { state: 'Published' }), when('get', ['absent'], { state: 'Draft' }),
      ], ['Draft', 'Published']),
  ],
  instances: [member('adapter', 'PosterPrinterAdapter'), member('client', 'ProgrammeClient'), member('resource', 'DailyProgramme')],
  connections: [leg('put-programme', 'adapter.put', 'resource.put', 'call'), leg('get-programme', 'client.get', 'resource.get', 'call')],
  workloads: [offer('before', 'client.view', 'resource.absent', 0, 1), offer('publish', 'adapter.print', 'resource.stored', 2, 1),
    offer('repeat', 'adapter.print', 'resource.stored', 3, 1), offer('read-one', 'client.view', 'resource.present', 4, 1),
    offer('read-again', 'client.view', 'resource.present', 5, 1)],
});

const head = {
  id: 'AcquisitionHead', label: 'Sample and calibrate', kind: 'component', hostRoles: ['processor'],
  inputs: [{ id: 'sample', event: 'Sample', to: 'probe.measure' }],
  outputs: [{ id: 'reading', event: 'Reading', from: 'calibration.value' }],
  instances: [member('probe', 'Probe', 'processor'), member('calibration', 'Calibration', 'processor')],
  connections: [leg('calibrate', 'probe.raw', 'calibration.adjust')],
};
function instrument(connected) {
  const archive = behavior('RemoteArchive', { record: 'Reading' }, { saved: 'Receipt' }, [when('record', ['saved'], { durationMs: 2 })]);
  return example(connected ? 'instrument-connected' : 'instrument-basic',
    connected ? 'Connected instrument · remote archive' : 'Basic instrument · local reading', {
      types: [behavior('Probe', { measure: 'Sample' }, { raw: 'Raw' }, [when('measure', ['raw'], { durationMs: 1 })]),
        behavior('Calibration', { adjust: 'Raw' }, { value: 'Reading' }, [when('adjust', ['value'], { durationMs: 2 })]),
        ...(connected ? [archive] : [])],
      assemblyLibrary: [head], assemblies: [{ id: 'meter', definition: 'AcquisitionHead', hosts: { processor: 'Instrument' } }],
      styleClaims: [{ ...claim('component-based', { component: ['probe', 'calibration'] }), inAssembly: 'meter' }],
      hosts: [device('Instrument'), ...(connected ? [device('Lab')] : [])],
      instances: connected ? [member('archive', 'RemoteArchive', 'Lab')] : [],
      connections: connected ? [leg('remote-copy', 'meter.reading', 'archive.record')] : [],
      ...(connected && { networkLinks: [{ id: 'archive-uplink', from: 'Instrument', to: 'Lab', latencyMs: 1, bandwidthMbps: 1 }],
        eventSizes: { Reading: 125 } }),
      workloads: [{ ...offer('reading', 'meter.sample', 'meter.reading', 0, 12),
        ...(connected && { observations: [{ id: 'remote-copy', output: 'archive.saved', deadlineMs: 10 }] }) }],
    });
}

export const variationExamples = [classifier, policy, programme, instrument(false), instrument(true)];

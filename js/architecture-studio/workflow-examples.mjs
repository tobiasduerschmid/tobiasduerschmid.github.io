import { attachment, behavior, channel, claim, example, leg, member, offer, when } from './example-constructors.mjs';

const workflow = example('museum-workflow', 'Museum catalogue · parallel clearances', {
  styleClaims: [
    claim('fork-join', { fork: ['intake'], branch: ['photo', 'rights'], join: ['both-clearances'], sink: ['catalog'] }),
    claim('workflow', { source: ['intake'], step: ['photo', 'rights', 'both-clearances'], sink: ['catalog'] }),
  ],
  types: [
    behavior('Intake', { submit: 'Exhibit' }, { start: 'Exhibit' }, [when('submit', ['start'])]),
    behavior('Photography', { check: 'Exhibit', finish: 'Proof' }, { ready: 'Approval' }, [
      when('check', [], { requestClass: 'painting', timers: [{ input: 'finish', delayMs: 8 }] }),
      when('check', [], { requestClass: 'poster', timers: [{ input: 'finish', delayMs: 1 }] }),
      when('finish', ['ready']),
    ]),
    behavior('Rights', { check: 'Exhibit' }, { ready: 'Approval' }, [
      when('check', ['ready'], { requestClass: 'painting', durationMs: 3 }),
      when('check', ['ready'], { requestClass: 'poster', durationMs: 2 }),
    ]),
    behavior('Catalogue', { publish: 'Approval' }, { listed: 'Listing' }, [when('publish', ['listed'])]),
  ],
  instances: [member('intake', 'Intake'), member('photo', 'Photography'), member('rights', 'Rights'), member('catalog', 'Catalogue')],
  connectorTypes: [channel('ParallelReviews', 'broadcast', 'Exhibit', 'source', 'reviewer'),
    channel('AllApprovals', 'correlated-join', 'Approval', 'branch', 'complete')],
  connectorInstances: [
    { id: 'fork', type: 'ParallelReviews', attachments: [attachment('source', 'intake.start'),
      attachment('reviewer', 'photo.check'), attachment('reviewer', 'rights.check')] },
    { id: 'both-clearances', type: 'AllApprovals', attachments: [attachment('branch', 'photo.ready'),
      attachment('branch', 'rights.ready'), attachment('complete', 'catalog.publish')] },
  ],
  workloads: [offer('painting', 'intake.submit', 'catalog.listed', 0, 10, 'painting'),
    offer('poster', 'intake.submit', 'catalog.listed', 1, 10, 'poster')],
});

function mapper(id, keys, durationMs) {
  return behavior(id, { scan: 'Survey' }, { fern: 'Unit', moss: 'Unit', finished: 'Partition' },
    [when('scan', [...keys, 'finished'], { durationMs })]);
}

const counts = ['zero', 'one', 'two', 'three', 'over'];
const reducer = behavior('SpeciesCounter', { increment: 'Unit', finish: 'Flush' },
  { ...Object.fromEntries(counts.map(id => [id, 'Count'])), tallied: 'Tally' },
  counts.flatMap((state, index) => [
    when('increment', [], { state, nextState: counts[Math.min(index + 1, counts.length - 1)] }),
    when('finish', [state, 'tallied'], { state, nextState: 'zero' }),
  ]), counts);

const survey = example('keyed-reduction', 'Plant survey · shuffle by species and reduce', {
  types: [behavior('SurveyJob', { start: 'Survey', allMapped: 'Partition', allTallied: 'Tally' },
    { partitions: 'Survey', busy: 'Busy', close: 'Flush', completed: 'Complete' }, [
      when('start', ['partitions'], { state: 'Idle', nextState: 'Running' }),
      when('start', ['busy'], { state: 'Running' }), when('allMapped', ['close'], { state: 'Running' }),
      when('allTallied', ['completed'], { state: 'Running', nextState: 'Idle' }),
    ], ['Idle', 'Running']),
    mapper('NorthMap', ['fern', 'fern', 'moss'], 2), mapper('SouthMap', ['fern', 'moss'], 3), reducer],
  instances: [member('job', 'SurveyJob'), member('north', 'NorthMap'), member('south', 'SouthMap'),
    member('ferns', 'SpeciesCounter'), member('mosses', 'SpeciesCounter')],
  connections: [
    leg('north-ferns', 'north.fern', 'ferns.increment'), leg('south-ferns', 'south.fern', 'ferns.increment'),
    leg('north-mosses', 'north.moss', 'mosses.increment'), leg('south-mosses', 'south.moss', 'mosses.increment'),
  ],
  connectorTypes: [channel('PartitionWork', 'broadcast', 'Survey', 'job', 'mapper'),
    channel('PartitionBarrier', 'correlated-join', 'Partition', 'partition', 'job'),
    channel('EndOfShuffle', 'broadcast', 'Flush', 'job', 'reducer'),
    channel('CompletedTallies', 'correlated-join', 'Tally', 'reducer', 'job')],
  connectorInstances: [
    { id: 'map', type: 'PartitionWork', attachments: [attachment('job', 'job.partitions'), attachment('mapper', 'north.scan'), attachment('mapper', 'south.scan')] },
    { id: 'mapped', type: 'PartitionBarrier', attachments: [attachment('partition', 'north.finished'), attachment('partition', 'south.finished'),
      attachment('job', 'job.allMapped')] },
    { id: 'reduce', type: 'EndOfShuffle', attachments: [attachment('job', 'job.close'), attachment('reducer', 'ferns.finish'), attachment('reducer', 'mosses.finish')] },
    { id: 'counted', type: 'CompletedTallies', attachments: [attachment('reducer', 'ferns.tallied'), attachment('reducer', 'mosses.tallied'),
      attachment('job', 'job.allTallied')] },
  ],
  workloads: [{ ...offer('survey', 'job.start', 'job.completed', 0, 10),
    assertions: [{ output: 'ferns.three', count: 1 }, { output: 'mosses.two', count: 1 }],
    observations: [{ id: 'busy', output: 'job.busy', deadlineMs: 1 }] }],
});

export const workflowExamples = [workflow, survey];

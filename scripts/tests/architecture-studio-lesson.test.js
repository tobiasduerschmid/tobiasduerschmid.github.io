const assert = require('node:assert/strict');
const test = require('node:test');

async function designs() {
  const { showCueExamples } = await import('../../js/architecture-studio/show-cue-examples.mjs');
  const { analyzeArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  return showCueExamples.map(example => analyzeArchitecture(example.model));
}

test('the two concert designs trace the same original cue from the desk to the display and archive', async () => {
  const [call, bus] = await designs();
  const stageCueOutputs = run => run.trace
    .filter(event => event.request === 'stage-cues:2' && event.event === 'Output')
    .filter(event => /^(display\.displayed|archive\.recorded|desk\.(confirmed|accepted))$/.test(event.subject))
    .map(event => [event.subject, Number(event.timeMs.toFixed(6))]);
  // Each venue hop takes 0.001 ms plus 64 bytes at 1000 Mbps = 0.001512 ms. A matched reply resumes the desk ahead of
  // queued cues: stage cue 1 is shown 0–20 ms and archived 20–140; note 1 is archived 140–260; stage cue 2 is shown
  // 260–280 (hop 7), its reply sends it straight to the archive 280–400 (hop 9), and the archive reply confirms it (hop 10).
  assert.deepEqual(stageCueOutputs(call), [
    ['display.displayed', 280.010584], ['archive.recorded', 400.013608], ['desk.confirmed', 400.01512],
  ]);
  assert.deepEqual(stageCueOutputs(bus), [
    ['desk.accepted', 60], ['display.displayed', 80.001512], ['archive.recorded', 360.001512],
  ]);
  assert.equal(call.traceTruncated || bus.traceTruncated, false);
});

test('the concert comparison uses the same display and archive denominators and different desk milestones', async () => {
  const [call, bus] = await designs();
  const row = (run, workload, id) => run.simulated.workloads.find(item => item.id === workload)
    .observations.find(observation => observation.id === id);
  const comparison = [call, bus].map(run => {
    const display = row(run, 'stage-cues', 'display');
    const excluded = row(run, 'operator-notes', 'display');
    const archives = ['stage-cues', 'operator-notes'].map(id => row(run, id, 'archive'));
    return {
      stage: [display.offered, display.applicable, display.eligible, display.onTime, display.late, Number(display.latency.meanMs.toFixed(6))],
      operator: [excluded.offered, excluded.applicable, excluded.eligible],
      archivesOnTime: archives.reduce((sum, result) => sum + result.onTime, 0),
    };
  });
  // Calls: stage cues are displayed after 20.001512, 220.010584 and 420.019656 ms (cue 3 waits for note 2's archive
  // round trip, 400.01512–520.018144 ms, then is shown 520.019656–540.019656), so only the first meets 80 ms and the
  // mean is 660.031752 / 3 = 220.010584 ms.
  assert.deepEqual(comparison, [
    { stage: [3, 3, 3, 1, 2, 220.010584], operator: [3, 0, 0], archivesOnTime: 6 },
    { stage: [3, 3, 3, 3, 0, 20.001512], operator: [3, 0, 0], archivesOnTime: 6 },
  ]);
  assert.equal(row(call, 'stage-cues', 'confirmed').output, 'desk.confirmed');
  assert.equal(row(bus, 'stage-cues', 'accepted').output, 'desk.accepted');
});

test('both concert styles use the same venue links and only calls carry matched replies back', async () => {
  const [call, bus] = await designs();
  const traffic = run => (run.simulated.network?.links ?? []).map(link =>
    [link.from, link.to, link.deliveredFrames, link.deliveredBytes]);
  assert.deepEqual(traffic(call), [
    ['DeskDevice', 'StageDevice', 3, 192], ['StageDevice', 'DeskDevice', 3, 192],
    ['DeskDevice', 'ArchiveDevice', 6, 384], ['ArchiveDevice', 'DeskDevice', 6, 384],
  ]);
  assert.deepEqual(traffic(bus), [
    ['DeskDevice', 'StageDevice', 3, 192], ['StageDevice', 'DeskDevice', 0, 0],
    ['DeskDevice', 'ArchiveDevice', 6, 384], ['ArchiveDevice', 'DeskDevice', 0, 0],
  ]);
});

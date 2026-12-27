// The frame instrument's readout: what the crew would feel in one docking frame. Pure: a measurement of
// measure-frame.mjs becomes one sentence (the instrument's text alternative), the answer docking gets, and one bar
// per job from the tick it started to the tick it finished, against its deadline and the frame's ten ticks.
import { FRAME_TICKS, LISTENERS, listener } from './exercises/last-light-frame.mjs';

const ticksAfter = (count, whose) => `${count} tick${count === 1 ? '' : 's'} after ${whose} deadline of`;

/** ", exactly on its deadline", ", 3 ticks after its deadline of 4", or nothing for a job done early. */
function against(finish, due, whose) {
  if (finish === due) return `, exactly on ${whose} deadline`;
  return finish > due ? `, ${ticksAfter(finish - due, whose)} ${due}` : '';
}

const ran = (measurement, id) => measurement.sampled[id] ? 'sampled' : 'in full';

/** The tick each job started: its finish less its service time, in full or sampled. */
function startOf(measurement, id) {
  const { ticks } = listener(id);
  return measurement.finish[id] - (measurement.sampled[id] ? ticks.sampled : ticks.full);
}

/** What the instrument shows for one docking frame of a recognised Last Light design. */
export function frameReadout(measurement) {
  const { finish, due } = measurement;
  // Said only when the processor was asked to choose: first come, first served takes them in that order anyway.
  const order = measurement.oneAtATime && measurement.scheduling !== 'arrival'
    ? 'The tracker called each job in turn and waited for each reply, so the processor took one report at a time, in the tracker’s order. '
    : '';
  const air = `Crew air finished at tick ${finish.crewAir}${against(finish.crewAir, due.crewAir, 'its')} ` +
    `and pod air at tick ${finish.podAir}${against(finish.podAir, due.podAir, 'its')}.`;
  const extras = `The voice channel ran ${ran(measurement, 'voice')} and finished at tick ${finish.voice}${against(finish.voice, due.voice, 'its')}, ` +
    `the charts ${ran(measurement, 'charts')} at tick ${finish.charts}${against(finish.charts, due.charts, 'their')}.`;
  const unanswered = measurement.dockingKnows ? ''
    : ' Docking was never told that pod air acted: pod air only received the publication, and nothing replied.';
  const bars = LISTENERS.map(({ id, name }) => ({
    id, name, from: startOf(measurement, id), to: finish[id], due: due[id], late: finish[id] > due[id], ran: ran(measurement, id),
  })).sort((a, b) => a.from - b.from);
  return {
    sentence: order + air + ' ' + extras + unanswered,
    answer: measurement.dockingKnows ? 'Yes: docking called pod air and waited for its reply' : 'No: pod air only received the publication',
    late: measurement.late.length ? measurement.late.map(id => listener(id).name).join(', ') : 'Nothing',
    bars,
    limit: FRAME_TICKS,
  };
}

/** What the instrument assumes, shown in its disclosure. */
export const FRAME_ASSUMPTIONS = [
  'One tick is one simulated millisecond. Each pass of the survey probe brings one position report from the pods, and the next comes ten ticks later: that is one docking frame.',
  'The processor has one lane and finishes a job before it starts the next.',
  'Sampled, the voice channel takes 1 tick instead of 3, and the charts 2 instead of 4. Sampling is modelled as a shorter job.',
  'The reports reach the processor in the order they are sent, crew air’s first and pod air’s last.',
  'Whether docking learns that pod air acted is the Studio’s style check of the claim that docking calls pod air.',
];

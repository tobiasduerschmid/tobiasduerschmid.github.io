import { analyzeArchitecture, singlePointsOfFailure } from '../architecture-studio/analysis.mjs';
import { button, element, showPanel } from './console.mjs';
import { missionDesign, queueJobs, rescueJobs } from './studio-model.mjs';
import { missions } from './voyage.mjs';

function row(...items) {
  const group = element('div', '', 'drill-row');
  group.append(...items);
  return group;
}

function toggle(label, change) {
  const state = element('span');
  state.setAttribute('aria-hidden', 'true');
  const control = button(label, change);
  control.append(state);
  function set(on) {
    control.setAttribute('aria-pressed', String(on));
    state.textContent = on ? 'On' : 'Off';
  }
  return { control, set };
}

// The variation in the handbook starts the primary on rail B, so the student
// cannot repeat the exercise's answer from memory.
const otherRail = rail => rail === 'A' ? 'B' : 'A';
function mirrorRails(design) {
  for (const item of design.instances) {
    if (/^Rail[AB]$/.test(item.host)) item.host = 'Rail' + otherRail(item.host.slice(-1));
  }
  return design;
}

function outage(board, report, { primaryRail = 'A' } = {}) {
  const rails = ['A', 'B'];
  const tests = new Map();
  let backup = primaryRail;
  const placement = rails.map(rail => button('Replica on ' + rail, () => {
    if (backup === rail) return;
    backup = rail;
    tests.clear();
    render();
  }));
  const racks = rails.map(rail => {
    const rack = element('div', '', 'drill-rack');
    const load = element('span');
    const result = element('strong');
    rack.append(element('h3', 'Rail ' + rail), load, button('Trip rail ' + rail, () => render(rail)), result);
    return { rack, load, result };
  });
  board.append(element('p', 'The primary oxygen controller runs on rail ' + primaryRail + '. Place its replica and survive both power cuts. Each test starts with both rails on.'),
    row(...placement), row(...racks.map(item => item.rack)));

  function render(cut) {
    const built = missionDesign(0, { replication: 'replicated', placement: backup === primaryRail ? 'together' : 'isolated' });
    const design = primaryRail === 'A' ? built : mirrorRails(built);
    if (cut) {
      const [probe] = singlePointsOfFailure(design);
      tests.set(cut, probe.reachable && !probe.hosts.includes('Rail' + cut));
    }
    rails.forEach((rail, index) => {
      const { rack, load, result } = racks[index];
      placement[index].setAttribute('aria-pressed', String(backup === rail));
      const copies = design.instances.filter(item => item.host === 'Rail' + rail);
      load.textContent = copies.map(item => item.id === 'primary' ? 'Primary' : 'Replica').join(' + ') || 'No controller';
      rack.dataset.result = tests.has(rail) ? tests.get(rail) ? 'pass' : 'fail' : 'idle';
      result.textContent = { pass: 'Air available', fail: 'Air lost', idle: 'Untested' }[rack.dataset.result];
    });
    if (!cut) return report('Replica on rail ' + backup + '. Which controller could answer if rail ' + primaryRail + ' failed?');
    if (!tests.get(cut)) return report('Rail ' + cut + ' took both copies down. Try moving the replica to a different power supply.');
    if (tests.get('A') && tests.get('B')) {
      return report('Each cut left one controller reachable. In Studio, check that the replica has an independent host in Deployment.',
        'An independent replica kept air available after either rail failed.');
    }
    const survivor = otherRail(cut);
    report('Rail ' + survivor + ' kept air available. Now trip rail ' + survivor + ' to test the other failure.');
  }
  render();
}

// Read completion times from Studio, including late jobs that follow an on-time one.
export function timeline(screen, run, jobs) {
  const [burst] = run.simulated.workloads;
  const order = [...burst.observations].sort((a, b) => a.latency.meanMs - b.latency.meanMs);
  const total = order.at(-1).latency.meanMs;
  const limit = jobs.archive.deadline;
  const list = element('ol', '', 'drill-timeline');
  for (const { id, latency, deadlineMs, onTime } of order) {
    const { name, duration } = jobs[id];
    const finish = latency.meanMs;
    const entry = element('li');
    entry.dataset.result = onTime ? 'pass' : 'fail';
    entry.append(element('span', name + ' · ' + duration + (duration === 1 ? ' tick' : ' ticks')),
      element('span', 'Finish ' + finish + ' · Due ' + deadlineMs), element('strong', onTime ? 'On time' : 'Late'));
    const scale = 100 / Math.max(limit, total);
    entry.style.setProperty('--start', (finish - duration) * scale + '%');
    entry.style.setProperty('--end', finish * scale + '%');
    list.append(entry);
  }
  screen.replaceChildren(element('h3', 'Processor · ' + total + ' of ' + limit + ' ticks'), list);
  const late = order.find(task => !task.onTime);
  const delay = late && late.latency.meanMs - late.deadlineMs;
  const warning = late && jobs[late.id].name + ' finished ' + delay + (delay === 1 ? ' tick' : ' ticks') + ' late.';
  return { total, limit, late, warning, order };
}

function dispatch(board, report) {
  let queued = false;
  let order = Object.keys(queueJobs);
  const screen = element('div');
  const archive = toggle('Queue archive', () => {
    queued = !queued;
    order = Object.keys(queueJobs);
    render();
  });
  const controls = order.map(id => button(queueJobs[id].name + ' first', () => {
    if (queued) order = [id, ...order.filter(job => job !== id)];
    render();
  }));
  board.append(element('p', 'The survey beacon arrives just as the air check and archive request the processor. Queue the archive, then move jobs to the front until all three finish on time.'),
    row(archive.control), row(...controls), screen);

  function render() {
    archive.set(queued);
    for (const control of controls) control.disabled = !queued;
    const design = missionDesign(1, { communication: queued ? 'async' : 'blocking', scheduling: 'arrival' });
    const scheduler = design.types.find(type => type.id === 'ArrivalOrder');
    scheduler.handlers[0].outcomes[0].emit = order;
    const result = timeline(screen, analyzeArchitecture(design), queueJobs);
    if (!queued) return report('The blocking call keeps the coordinator waiting four ticks for the archive. Crew air is due by tick three.');
    if (result.late) {
      const hint = order.at(-1) === 'archive' ? 'Which job has the earliest deadline?' : 'Move both urgent jobs ahead of the archive.';
      return report(result.warning + ' ' + hint);
    }
    const times = result.order.map(job => queueJobs[job.id].name + ' at tick ' + job.latency.meanMs);
    report('In Studio, pair an asynchronous queue with earliest deadline first to repeat this order.',
      'All deadlines met. ' + times.join(', ') + '.');
  }
  render();
}

// The drill lets players vary the radio trace while keeping Studio's actual hangar filters.
function launches(numbers, history) {
  if (!numbers.length) return [];
  const design = missionDesign(2, { location: 'receiver', key: 'number', history });
  design.workloads = numbers.map((number, index) => {
    const delivery = design.workloads[index];
    delivery.requestClass = 'Order' + number;
    for (const check of delivery.assertions) check.count = numbers.indexOf(number) === index ? 1 : 0;
    return delivery;
  });
  return analyzeArchitecture(design).simulated.workloads.map(job => job.assertions.find(check => check.output === 'bay.sent').observed);
}

function echo(board, report) {
  const numbers = [];
  const table = element('table', '', 'drill-echo');
  const deliveries = [41, 42].map(number => button('Deliver ' + number, () => {
    if (numbers.length === 3) return;
    numbers.push(number);
    render();
  }));
  const undo = button('Undo delivery', () => {
    if (!numbers.length) return;
    numbers.pop();
    render();
  });
  board.append(element('p', 'One pod goes to the coast and one to the lake. Both orders say “Launch one pod.” If the hangar remembers only the last number, which three deliveries trigger an extra launch?'),
    row(...deliveries, undo), table);

  function line(label, values, heading = false) {
    const tr = element('tr');
    const title = element('th', label);
    title.scope = 'row';
    tr.append(title);
    for (let i = 0; i < 3; i++) {
      const cell = element(heading ? 'th' : 'td', values[i] ?? '—');
      if (heading) cell.scope = 'col';
      else if (values[i]) cell.dataset.result = values[i] === 'Sent' && numbers.indexOf(numbers[i]) < i ? 'fail' : 'pass';
      tr.append(cell);
    }
    return tr;
  }
  function render() {
    deliveries.forEach(control => control.setAttribute('aria-disabled', String(numbers.length === 3)));
    undo.setAttribute('aria-disabled', String(!numbers.length));
    const last = launches(numbers, 'last');
    const all = launches(numbers, 'all');
    const outcome = sent => sent ? 'Sent' : 'Held';
    table.replaceChildren(line('Order', numbers.map(String), true),
      line('Last only', last.map(outcome)), line('Flight log', all.map(outcome)));
    if (!numbers.length) return report('The two hangars check request numbers. Start with either number.');
    if (last.at(-1) !== all.at(-1)) {
      return report('Order ' + numbers[1] + ' displaced ' + numbers[0] + ' in memory. In Studio, keep every request number at the hangar receiver for this flight.',
        'Orders ' + numbers.join(', ') + ' launched three pods with one memory slot and two with a flight log.');
    }
    if (numbers.length === 3) return report('Both hangars agree. Undo a delivery and try repeating an order after a different one.');
    if (numbers[0] === numbers[1]) return report('Both caught the immediate retry. Undo it and send a different order between the two copies.');
    report(numbers.length === 1 ? 'Both launched one pod. Which order would replace the last number?'
      : 'Both launched two pods. Only the flight log still remembers ' + numbers[0] + '. Try sending it again.');
  }
  render();
}

function rescue(board, report) {
  const plan = { ...missions[3].initial };
  const air = { replication: 'replicated', placement: 'isolated' };
  const screen = element('div');
  const switches = [
    ['Prioritize air', 'scheduling', 'deadline', 'arrival'],
    ['Voice guidance', 'voice', 'full', 'short'],
    ['Full charts', 'charts', 'full', 'short'],
  ].map(([label, key, on, off]) => {
    const item = toggle(label, () => {
      plan[key] = plan[key] === on ? off : on;
      render();
    });
    return { ...item, enabled: () => plan[key] === on };
  });
  board.append(element('p', 'Supply air to the cabins and docking collar. Send coordinates to the pods and save the route from the survey probe. Which extras fit in ten ticks?'),
    row(...switches.map(item => item.control)), screen);
  function render() {
    switches.forEach(item => item.set(item.enabled()));
    const { total, limit, late, warning } = timeline(screen, analyzeArchitecture(missionDesign(3, plan, air)), rescueJobs(plan));
    if (late?.id === 'guests') return report(warning + ' Both air jobs need the first four ticks.');
    if (total > limit) return report('Air is safe, but the link closes one tick early. Dropping voice or trimming the charts saves two ticks.');
    const kept = plan.voice === 'full' ? 'coordinates, voice and the route' : plan.charts === 'full' ? 'coordinates and full charts' : 'coordinates and the route';
    report('You kept ' + kept + '. In Studio, try a different mix with earliest deadline first.',
      'Completed the docking checks and transmissions in ' + total + ' ticks. Kept ' + kept + '.');
  }
  render();
}

const drills = [
  ['Trip the breakers', outage],
  ['Beat the beacon', dispatch],
  ['Catch the echo', echo],
  ['Ten ticks to dock', rescue],
];

/** `variation` changes a drill's starting numbers; the outage drill takes `{ primaryRail }`. */
export function createDrill(index, { back, solved, explain, variation }) {
  const [title, play] = drills[index];
  const content = element('div', '', 'drill');
  const board = element('div');
  const feedback = element('p', '', 'drill-feedback');
  feedback.setAttribute('role', 'status');
  let recorded = false;
  function report(message, summary) {
    feedback.classList.toggle('complete', Boolean(summary));
    feedback.textContent = (summary ? 'Drill complete. ' : '') + message;
    explain?.(feedback.textContent);
    if (summary && !recorded) {
      recorded = true;
      solved(summary);
    }
  }
  function reset() {
    board.replaceChildren();
    play(board, report, variation);
  }
  const actions = element('div', '', 'actions');
  actions.append(button('Reset drill', reset), button('Back', back, 'action'));
  content.append(board, feedback, actions);
  reset();
  return { title, content };
}

export function openDrill(index, actions) {
  const { title, content } = createDrill(index, actions);
  showPanel('Training · ' + missions[index].lesson, title, content);
}

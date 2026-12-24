// Dead Air's parts as the board names them: in a sentence, and on a button.
export const PART_NAMES = Object.freeze({
  sensor: { said: 'the air sensor', label: 'Air sensor' },
  cabin: { said: 'the cabin air', label: 'Cabin air' },
  fans: { said: 'the fan drive', label: 'Fan drive' },
  monitor: { said: 'the watchdog', label: 'Watchdog' },
  primary: { said: 'the primary', label: 'Primary controller' },
  spare: { said: 'the warm spare', label: 'Warm spare' },
  Reserve: { said: 'the reserve computer', label: 'Reserve computer' },
  RailA: { said: 'the rail A computer', label: 'Rail A computer' },
  RailB: { said: 'the rail B computer', label: 'Rail B computer' },
});

/**
 * Everything else a student can select in the Studio's three views, as a sentence names it: the data cables between
 * the computers (Deployment), the message paths and the heartbeats' oval (Architecture, Availability). Keyed as
 * `selectionKey` gives them.
 */
export const SELECTION_NAMES = Object.freeze({
  'network-link:railLink': 'the data cable between the rail computers',
  'network-link:reserveA': 'the data cable between the reserve computer and the rail A computer',
  'network-link:reserveB': 'the data cable between the reserve computer and the rail B computer',
  'connection:sample': 'the message path from the air sensor to the cabin air',
  'connection:level': 'the message path from the cabin air to the air sensor',
  'connection:primaryReading': 'the message path of the readings to the primary',
  'connection:spareReading': 'the message path of the readings to the spare',
  'connection:primaryCommand': 'the message path of the primary’s commands to the fan drive',
  'connection:spareCommand': 'the message path of the spare’s commands to the fan drive',
  'connection:airflow': 'the message path from the fan drive to the cabin air',
  'connector-instance:watch': 'the oval that carries the heartbeats',
});

/**
 * The board's key for what a Studio select event names: a part or a computer by its id (an allocation line, the line
 * from a part to its computer, stands for the part), anything else as `kind:id`.
 */
export function selectionKey(target) {
  if (typeof target?.id !== 'string') return null;
  // A node's id carries its kind (`instance:primary`); an edge's kind comes beside it (`network-link`, `railLink`).
  const kind = target.kind && target.kind !== 'node' && !target.id.startsWith(target.kind + ':') ? target.kind + ':' : '';
  const key = kind + target.id;
  const allocation = /^(?:allocation:)?instance:([^:]+):host$/.exec(key);
  if (allocation) return allocation[1];
  if (key.startsWith('connector-attachment:')) return 'connector-instance:' + key.split(':')[1];
  return key.replace(/^(instance|host|node):/, '');
}

/** How a sentence names what `key` (selectionKey) selects; a part the student added has no name of its own. */
export const saidOf = key => PART_NAMES[key]?.said ?? SELECTION_NAMES[key] ?? 'that part';

/**
 * What the exercise gives in every phase, so the Studio refuses an edit the judge cannot run: the computers (none
 * added, renamed or removed), the data cables between them, and how each kind of part works (the watchdog's timeout is
 * a field the mission opens: `show.fields.instance`).
 */
export const STRUCTURE_GIVEN = Object.freeze([
  { path: 'hosts', name: 'the computers' },
  { path: 'networkLinks', name: 'the data cables' },
  { path: 'types', name: 'how the parts work' },
]);

/** What phase 3's Studio keeps as given: the structure, and the loop's parts stay on the reserve computer. */
export const DESIGN_GIVEN = Object.freeze([
  ...STRUCTURE_GIVEN,
  { path: 'instances.sensor.host', name: 'the air sensor' },
  { path: 'instances.cabin.host', name: 'the cabin air' },
  { path: 'instances.fans.host', name: 'the fan drive' },
]);

// The timing is here, not with the design: the opening page reads it, and must not load the Studio for two numbers.
/** The watchdog's heartbeat timing as found: a heartbeat every tick, suspicion after four silent ticks. */
export const HEARTBEAT = Object.freeze({ intervalMs: 1, timeoutMs: 4 });
/** Ticks a controller takes to start. */
export const STARTUP_TICKS = 2;

/**
 * The breaker panel: two breaker handles and a lamp row for the loads, each lamp lit or dark with its word. No wiring
 * is drawn or named, so which load hangs on which rail is found by pulling a breaker (decision D2).
 *
 * - `mode: 'diagnose'`: the locked-out rail carries its tag, and the student pulls the other on the design as found.
 *   The pull saves `products.diagnose.ranBroken` and plays the run on the exercise's instrument.
 * - `mode: 'guard'`: Kite's patch is on the ship. Mara's drill, then the pulls the table offers, each running the
 *   Guard check whose stimuli it matches (guard-check.mjs runCheck); runs are kept in `products.guard.checks` as built.
 *   A pull that catches the patch brings the repair key.
 *
 * `panel` is the exercise's breaker table (exercises/dead-air-panels.mjs `breakerPanel`); Guard's texts are the
 * exercise's `guard`. ctx: getState(), change(mutate), entry, exercise.
 */
import { runCheck } from '../guard-check.mjs';
import { kiteClip, kiteVoiced } from '../kite-clips.mjs';
import { btn, drawing, el, panelFrame, svgEl } from './panel-parts.mjs';

const lampDrawing = () => drawing('0 0 24 24', 'breaker-lamp-glass',
  svgEl('circle', { cx: 12, cy: 12, r: 10 }, 'breaker-lamp-rim'), svgEl('circle', { cx: 12, cy: 12, r: 6.5 }, 'breaker-lamp-core'));

// A breaker: its slot and a handle the CSS moves up (closed) or down (pulled).
const handleDrawing = () => drawing('0 0 40 64', 'breaker-handle',
  svgEl('rect', { x: 12, y: 4, width: 16, height: 56, rx: 4 }, 'breaker-slot'),
  svgEl('rect', { x: 6, y: 8, width: 28, height: 18, rx: 3 }, 'breaker-lever'));

const sameStimuli = (check, stimulusIds) => {
  const own = check.stimulusIds ?? [check.stimulusId];
  return own.length === stimulusIds.length && own.every(id => stimulusIds.includes(id));
};
const railOf = stimulusId => ({ 'rail-a': 'RailA', 'rail-b': 'RailB' })[stimulusId];

/** Where each load of the table runs in `design`: a controller by the exercise's rails, any other part by its host. */
function hostsOf(entry, design, loads) {
  const controllers = entry.design.simpleValues(design);
  return Object.fromEntries(loads.map(load => [load.id, controllers[load.id] ?? design.instances.find(item => item.id === load.id)?.host]));
}

function railsAndLamps(panel, { lockedRail }) {
  const rails = panel.rails.map(rail => {
    const item = el('li', '', 'breaker');
    item.dataset.rail = rail.id;
    item.dataset.state = 'closed';
    const name = el('span', rail.name, 'breaker-name');
    const state = el('span', panel.closed, 'breaker-state');
    item.append(handleDrawing(), name, state);
    if (rail.id === lockedRail) item.append(el('span', panel.lockedOut, 'breaker-tag'));
    return { rail, item, state };
  });
  const railList = el('ul', '', 'breaker-rails');
  railList.append(...rails.map(rail => rail.item));
  const lampSet = el('div', '', 'breaker-loads');
  const lampTitle = el('p', panel.loadsLegend, 'breaker-loads-title');
  const lampList = el('ul', '', 'breaker-lamps');
  const lamps = panel.loads.map(load => {
    const item = el('li', '', 'breaker-lamp');
    item.dataset.state = 'on';
    const word = el('span', panel.on, 'breaker-lamp-word');
    item.append(lampDrawing(), el('span', load.label, 'breaker-lamp-label'), word);
    lampList.append(item);
    return { load, item, word };
  });
  lampSet.append(lampTitle, lampList);
  return { rails, railList, lamps, lampSet };
}

export function mountBreakerPanel(container, ctx, panel, { mode }) {
  const { entry, exercise } = ctx;
  const { root, body, status } = panelFrame(container, { title: panel.title, kind: 'breakers' });
  root.dataset.mode = mode;
  const parts = railsAndLamps(panel, { lockedRail: mode === 'diagnose' ? panel.diagnose.lockedRail : null });
  const keys = el('div', '', 'breaker-keys');
  const after = el('div', '', 'breaker-after');
  const instrumentArea = el('section', '', 'breaker-instrument');
  instrumentArea.setAttribute('aria-label', entry.instrument.label);
  instrumentArea.hidden = true;
  body.append(parts.railList, parts.lampSet, keys, after, instrumentArea);
  let instrument = null;

  /** Shows `rails` pulled on `design`, the loads it leaves without power dark; returns the labels of those loads. */
  function pull(design, rails) {
    for (const { rail, item, state } of parts.rails) {
      const pulled = rails.includes(rail.id);
      item.dataset.state = pulled ? 'pulled' : 'closed';
      state.textContent = pulled ? panel.open : panel.closed;
    }
    const hosts = hostsOf(entry, design, panel.loads);
    const off = [];
    for (const { load, item, word } of parts.lamps) {
      const dark = rails.includes(hosts[load.id]);
      item.dataset.state = dark ? 'off' : 'on';
      word.textContent = dark ? panel.off : panel.on;
      if (dark) off.push(load.label);
    }
    return off;
  }

  function play(design, stimulusId, again) {
    const readout = entry.instrument.readout(entry.measuring.measure(design, { stimulusId }), design);
    instrumentArea.hidden = false;
    instrument ??= entry.instrument.mount(instrumentArea);
    if (again) instrument.replay(readout);
    else instrument.show(readout);
  }

  const mounted = mode === 'diagnose' ? diagnoseKeys() : guardKeys();

  function diagnoseKeys() {
    const { diagnose } = panel;
    const design = entry.design.startingDesign();
    const stimulusId = exercise.diagnose.run.stimulusId;
    const pullKey = btn(diagnose.pull, () => {
      const again = ctx.getState().products.diagnose.ranBroken === true;
      if (!again) ctx.change(all => { all.diagnose.ranBroken = true; });
      show(again);
    }, 'action breaker-pull');
    keys.append(pullKey);
    function show(again = false) {
      const off = pull(design, [diagnose.rail]);
      status.say(off.length ? diagnose.pulled(off) : diagnose.nothingOff);
      // The bet is settled by what the pull showed.
      const bet = exercise.diagnose.prediction.choices.find(choice => choice.id === ctx.getState().products.diagnose.prediction?.choice);
      after.replaceChildren(...(bet ? [el('p', bet.feedback, 'breaker-bet')] : []));
      play(design, stimulusId, again);
    }
    if (ctx.getState().products.diagnose.ranBroken) show();
    return { focus: () => pullKey.focus() };
  }

  function guardKeys() {
    const { guard } = exercise;
    const products = () => ctx.getState().products;
    const { model: design, controls } = products().design;
    const patch = entry.design.kitePatch(design, controls);
    const words = entry.guardWords(design, controls);
    const checks = guard.checks(words);
    const rightCheck = checks.find(check => check.right);
    const drillCheck = checks.find(check => sameStimuli(check, ['program-stop']));
    const offered = panel.guard.pulls.flatMap(spec => {
      const check = checks.find(item => sameStimuli(item, spec.stimulusIds));
      return check ? [{ spec, check }] : [];
    });
    const repaired = () => products().guard.checks.some(run => run.checkId === rightCheck.id && run.passed);
    const caught = () => products().guard.checks.some(run => run.passed === false);
    const ran = (check, passed) => ctx.change(all => {
      all.guard.checks = [...all.guard.checks, { checkId: check.id, passed, ...(check.narrow && !passed ? { narrow: true } : {}) }];
    });

    const drillKey = drillCheck ? btn(panel.guard.drill, () => {
      const passed = runCheck(entry, drillCheck, patch.design, controls);
      ran(drillCheck, passed);
      pull(patch.design, []);
      status.say(passed ? panel.guard.drillPassed : guard.rightFailed(words));
      play(patch.design, 'program-stop', false);
      update();
    }, 'breaker-drill') : null;
    const pullKeys = offered.map(({ spec, check }) => {
      const key = btn(spec.label, () => {
        if (repaired()) return;
        const passed = runCheck(entry, check, patch.design, controls);
        ran(check, passed);
        describe(check, passed);
        update();
      }, 'breaker-pull');
      key.dataset.check = check.id;
      return key;
    });
    const repairKey = btn(guard.repairLabel, () => {
      if (repaired()) return;
      const passed = runCheck(entry, rightCheck, design, controls);
      ctx.change(all => {
        all.guard.checks = [...all.guard.checks, { checkId: rightCheck.id, passed }];
        all.guard.done = passed;
      });
      pull(design, []);
      if (passed) status.say(guard.repairPassed(words), 'done');
      play(design, guard.missedStimulus(words), true);
      update();
    }, 'action breaker-repair');

    // Kite's correction once his repair passes: on screen, with his voice when these words were recorded.
    function correct() {
      const text = guard.correction(words);
      const line = el('p', '', 'breaker-kite');
      line.append(el('span', panel.guard.kite, 'breaker-kite-who'), ' ', el('span', text, 'breaker-kite-text'));
      after.replaceChildren(line);
      if (!kiteVoiced(text)) return;
      const voice = btn(panel.guard.voice, () => {}, 'voice');
      after.append(voice);
      import('../sound.mjs').then(({ cueVoice }) => cueVoice(voice, kiteClip(text)));
    }
    const pullGroup = el('div', '', 'breaker-pulls');
    pullGroup.setAttribute('role', 'group');
    pullGroup.setAttribute('aria-label', panel.title);
    pullGroup.append(...pullKeys);
    keys.append(...(drillKey ? [drillKey] : []), pullGroup, repairKey);

    // What a pull shows: the rails it cut, the loads left dark where it failed, and the run it missed or caught.
    function describe(check, passed) {
      const stimulusIds = check.stimulusIds ?? [check.stimulusId];
      const missed = guard.missedStimulus(words);
      const shown = passed ? stimulusIds : [stimulusIds.includes(missed) ? missed : stimulusIds[0]];
      pull(patch.design, shown.map(railOf).filter(Boolean));
      const text = passed ? guard.weakPassed(words) + ' ' + guard.chooseAnother
        : guard.rightFailed(words) + (check.narrow ? ' ' + panel.guard.narrowFound : '');
      status.say(text, passed ? null : 'refused');
      play(patch.design, missed, false);
    }

    function update() {
      const done = repaired();
      if (done && !after.querySelector('.breaker-kite')) correct();
      repairKey.hidden = !caught() && !done;
      repairKey.setAttribute('aria-disabled', String(done));
      for (const key of pullKeys) key.setAttribute('aria-disabled', String(done));
    }

    // A reload shows the last run as it ended.
    const last = products().guard.checks.at(-1);
    if (last?.checkId === rightCheck.id && last.passed && repaired() && products().guard.checks.length > 1) {
      status.say(guard.repairPassed(words), 'done');
    } else if (last) {
      const check = checks.find(item => item.id === last.checkId);
      if (check === drillCheck) status.say(last.passed ? panel.guard.drillPassed : guard.rightFailed(words));
      else if (check) describe(check, last.passed);
    }
    update();
    return { focus: () => (drillKey ?? pullKeys[0]).focus(), update };
  }

  return {
    update: () => mounted.update?.(),
    focus: () => mounted.focus(),
    dispose: () => root.remove(),
  };
}

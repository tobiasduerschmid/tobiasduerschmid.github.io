/**
 * Dead Air as five places on the ship (plan section 2 with decisions D1 to D9; the shape is place-model.mjs): the
 * bridge, engineering, the software bay, the bridge again and the drill. Each place lists its things in reading
 * order, its talks, and its beats with Kite's lines; Kite's stops are built from these beats (place-model.mjs
 * stopsFromPlaces), so his words have one source. What a panel shows is the panel's table
 * (dead-air-panels.mjs), and a beat's `shows(src)` reads that same table.
 *
 * Every new line a character says is marked `unrecorded: true`: on screen as text until the story script is
 * recorded. Kite's silent instructions are plain strings.
 *
 * `src` for `shows` is the ledger's sources (dead-air-ledger.mjs `sources()`): the words built from the game's own
 * modules for the right path, named below where a beat reads them.
 *
 * Built by `deadAirPlaces(content)` from Dead Air's own content, which dead-air.mjs passes in.
 */
import {
  alarmPanel, alarmQualityShows, alarmShows, breakerDiagnoseShows, breakerGuardShows, breakerPanel, loopShows, patchShows,
  rackShows,
} from './dead-air-panels.mjs';
import { appendEntries } from '../quality-sheet.mjs';
import { citesOwnNumber, draftRecord, pinnedQuotes, recordProblems, revisitChoices, runChoices, withReview } from '../decision-record.mjs';

const right = answer => answer?.correct === true;
const caught = products => products.guard.checks.some(run => run.checkId !== 'drill' && run.passed === false);
const heard = (view, id) => Boolean(view?.heard?.has?.(id) || view?.pins?.has?.(id));
const latestPlan = products => products.design.plans?.at(-1) ?? null;
const separateRails = optionId => ['passive-redundancy', 'active-redundancy'].includes(optionId);
const unrecorded = text => ({ text, unrecorded: true });

// The design and its measuring, which the captain's questions need (the quality table, the runs' sentences), come from
// Dead Air's entry (dead-air-entry.mjs), which loads with the exercise room. Dead Air's content, which the bridge loads
// at the start of the game, so stays free of Architecture Studio's engine.
let measuring = null;
/**
 * Gives the places the design and its measuring: `{ options, startingDesign, recognise, measure, measureAll, meetsCard,
 * airReadout, qualityTable, sheetEntriesFor }`. Dead Air's entry calls it once, as it loads.
 */
export function useMeasuring(kit) {
  measuring = kit;
}
function kit() {
  if (!measuring) throw new Error('Dead Air’s places measure through its entry: load it first (exercise-registry.mjs loadEntry).');
  return measuring;
}

/** Dead Air's places, from its content. */
export function deadAirPlaces(content) {
  const { diagnose, design, guard, record } = content;
  const loopQuestion = diagnose.questions.find(question => question.id === 'loop-part');
  const blocker = diagnose.questions.find(question => question.id === 'blocker');
  // The quality table and measurements, as the entry would reach them, for the captain's questions.
  const tableOf = products => {
    const { options, startingDesign, recognise, measureAll, meetsCard, qualityTable } = kit();
    const tableEntry = { content, design: { options, startingDesign, recognise }, measuring: { measureAll, meetsCard } };
    return qualityTable(tableEntry, products.design.optionId, products);
  };
  const draftOf = products => products.decide.draft?.optionId === products.design.optionId
    ? products.decide.draft
    : draftRecord(content, tableOf(products), products.design.optionId);
  const keepDraft = (products, change) => { products.decide.draft = { ...draftOf(products), ...change }; };

  // ---------------------------------------------------------------- Bridge (Listen)
  const bridge = {
    id: 'bridge', step: 'listen', name: 'Bridge',
    backdrop: { scene: 'bridge' },
    arrival: 'The bridge runs on reserve air; Mara calls from engineering.',
    objective: 'Set the life-support alarm so a test can tell when the air is in danger.',
    things: [
      { id: 'captain', label: 'Captain Minho Ko', opens: 'captain' },
      { id: 'mara', label: 'Intercom: Mara Chawla', opens: 'mara' },
      { id: 'life-support', label: 'Life-support panel', opens: 'life-support' },
      { id: 'notebook', label: 'Notebook', opens: 'notebook' },
    ],
    talks: {
      captain: { speaker: 'captain', turns: ['air-need'] },
      // Mara answers the intercom from her console in engineering.
      mara: { speaker: 'engineer', turns: ['outage', 'coast'], scene: 'blackout' },
    },
    beats: [
      // Mara first: she says what failed, the words the captain's answer then uses. Kite rings whoever is still to ask.
      {
        id: 'ask-mara', thing: 'mara',
        kite: {
          todo: 'The alarm needs the crew’s numbers. Ask Mara first.',
          showed: 'Mara has answered.',
          see: 'The captain and Mara can each tell you part of what the alarm must watch.',
          why: 'An alarm set from a guess can ring at the wrong time, or never.',
        },
        followUps: ['why-crew', 'requirement', 'component'],
        done: (products, view) => heard(view, 'coast'),
      },
      {
        id: 'ask-captain', thing: 'captain', concept: 'stakeholder',
        kite: {
          todo: 'Now ask the captain.',
          showed: 'Their numbers are in.',
          see: 'The captain answers for everyone aboard.',
          why: 'What must still work is the crew’s to say, not ours.',
        },
        followUps: ['why-crew', 'requirement', 'component'],
        done: (products, view) => heard(view, 'air-need') && heard(view, 'coast'),
      },
      {
        id: 'set-alarm', thing: 'life-support', concept: 'scenario',
        kite: {
          todo: 'Set the alarm and arm it.',
          showed: 'That alarm is a quality attribute scenario: a failure to survive, and a measure a test can fail.',
          see: 'The panel sets what a test causes, what the alarm counts from, and after how many ticks it rings.',
          yours: 'Weigh what the captain needs the ship to live through, and when Mara’s fans start to coast.',
          why: 'An alarm that rings at the right tick is a requirement a test can check.',
        },
        retry: { when: products => products.card.stimulus?.correct === false || products.card.measure?.correct === false,
          text: 'Read why the panel refused, then change that row.' },
        followUps: ['stimulus', 'measure', 'tick'],
        shows: () => alarmShows(),
        done: products => right(products.card.stimulus) && right(products.card.measure),
      },
      {
        id: 'name-quality', thing: 'life-support', concept: 'quality-attribute',
        kite: {
          todo: unrecorded('Which quality does this alarm protect?'),
          showed: 'The alarm is complete.',
          see: 'The armed panel asks one more thing: what the alarm is there for.',
          yours: 'Read each choice as a question the alarm could be asking.',
          why: 'Naming the quality tells you what it will be weighed against later.',
        },
        followUps: ['quality', 'measure', 'failure'],
        shows: () => alarmQualityShows(),
        done: products => right(products.card.quality),
      },
    ],
    leave: { label: 'Go to engineering' },
    talkBack: 'Back to the bridge',
  };

  // ---------------------------------------------------------------- Engineering (Diagnose)
  // The bet's sides are the Diagnose prediction's choices with Mara's words (D2); their feedback waits for the pull,
  // where the breaker panel gives it.
  const betLabels = {
    'spare-saves': 'You’re right: the spare takes over',
    'coast-then-stop': 'It happens again: the fans coast, then the air stops',
    'stops-at-once': 'The air stops at once',
  };
  const engineering = {
    id: 'engineering', step: 'diagnose', name: 'Engineering',
    backdrop: { scene: 'blackout' },
    arrival: 'Engineering: Mara has reset rail A’s breaker, and the fans turn again.',
    objective: 'Find out what stops the air when rail A trips.',
    things: [
      { id: 'mara', label: 'Mara Chawla', opens: 'mara-bet' },
      { id: 'breakers', label: 'Breaker panel', opens: 'breakers' },
      { id: 'loop', label: 'Loop schematic', opens: 'loop-schematic', shownWhen: products => products.diagnose.ranBroken === true },
      { id: 'notebook', label: 'Notebook', opens: 'notebook' },
    ],
    talks: {
      'mara-bet': {
        speaker: 'engineer',
        script: [
          {
            id: 'bet', speaker: 'engineer', text: 'I bet it was the jump. Trip rail A again and the spare takes over.', unrecorded: true,
            answer: {
              kind: 'choose', prompt: 'Your side of the bet',
              choices: diagnose.prediction.choices.map(({ id, correct }) => ({ id, label: betLabels[id], correct })),
              value: products => products.diagnose.prediction,
              save: (products, answer) => { products.diagnose.prediction = answer; },
              // Mara's next question waits until the pull and the loop have shown what happened.
              done: products => products.diagnose.prediction !== null && products.diagnose.ranBroken === true &&
                right(products.diagnose.questions?.['loop-part']),
            },
          },
          {
            id: 'shared', speaker: 'engineer', text: 'So what took both controllers out?', unrecorded: true,
            answer: {
              kind: 'choose', prompt: 'Your answer', choices: blocker.choices,
              value: products => products.diagnose.questions?.blocker ?? null,
              save: (products, answer) => { products.diagnose.questions = { ...products.diagnose.questions, blocker: answer }; },
              done: products => right(products.diagnose.questions?.blocker),
            },
          },
        ],
      },
    },
    beats: [
      {
        id: 'bet', thing: 'mara',
        kite: {
          todo: 'Mara has a bet. Take a side, then pull the breaker.',
          showed: 'Bet taken.',
          see: 'Mara thinks the jump was the difference, not the ship.',
          yours: 'Weigh what you heard about the spare and the fans.',
          why: 'A side taken first shows you what you believed before the ship answers.',
        },
        followUps: ['predict', 'tick', 'requirement'],
        done: products => products.diagnose.prediction !== null,
      },
      {
        id: 'pull-a', thing: 'breakers',
        kite: {
          todo: 'Pull rail A.',
          showed: 'That is what lost power.',
          see: 'The lamps show which loads have power. Rail B is locked out.',
          why: 'The pull is evidence; the bet is only a belief until the ship answers it.',
        },
        showMe: { press: 'breakers', say: 'I opened the breaker panel. The pull is yours.' },
        followUps: ['predict', 'tick', 'failure'],
        shows: src => [...breakerDiagnoseShows(src.pulledOff, src.betFeedback), src.brokenRunSentence],
        done: products => products.diagnose.ranBroken === true,
      },
      {
        id: 'loop-part', thing: 'loop', concept: 'process-control',
        kite: {
          todo: unrecorded('Cabin air runs in a loop. Mark the part rail A took out.'),
          showed: 'That part decides.',
          see: 'The schematic draws the cabin air as a loop: each part feeds the next.',
          yours: 'Weigh which loads went dark when you pulled rail A.',
          why: 'Naming the part tells us where a fix must go.',
        },
        retry: { when: products => products.diagnose.questions?.['loop-part']?.correct === false, text: 'Read the panel’s note, then look at the lamps again.' },
        followUps: ['loop', 'connection', 'instrument'],
        shows: () => loopShows(loopQuestion),
        done: products => right(products.diagnose.questions?.['loop-part']),
      },
      {
        id: 'shared', thing: 'mara', concept: 'shared-cause',
        kite: {
          todo: 'Answer Mara.',
          showed: 'What you watched has a name: fault isolation.',
          see: 'Mara asks what both controllers had in common.',
          yours: 'Weigh what the lamps showed about both controllers at the moment of the pull.',
          why: 'A fix aimed at anything else would leave the air to stop again.',
        },
        retry: { when: products => products.diagnose.questions?.blocker?.correct === false, text: 'Read the note under your answer, then look at the lamps again.' },
        followUps: ['host', 'failure', 'run'],
        done: products => right(products.diagnose.questions?.blocker),
      },
    ],
    leave: { label: 'Go to the software bay' },
    talkBack: 'Back to engineering',
  };

  // ---------------------------------------------------------------- Software bay (Design)
  const { plan } = design;
  const cuts = content.stimuli.filter(stimulus => !stimulus.further);
  const cutLabels = cuts.map(stimulus => stimulus.label);
  const cutIds = cuts.map(stimulus => stimulus.id);
  const [railBlank, reasonBlank] = plan.blanks;
  const planChoice = (blank, products) => products.design.answers?.['plan-' + blank.id] ?? null;
  // The plan's blanks as Kite asks them; the rail's prompt names the spare as engineering's lamps did.
  const chooseBlank = (blank, prompt = blank.legend) => ({
    kind: 'choose', prompt,
    choices: blank.choices.map(({ id, label, right: isRight }) => ({ id, label, correct: blank.id === 'rail' || isRight === true })),
    value: products => planChoice(blank, products),
    save: (products, answer) => { products.design.answers = { ...products.design.answers, ['plan-' + blank.id]: answer }; },
    done: products => planChoice(blank, products) !== null,
  });
  const softwareBay = {
    id: 'software-bay', step: 'design', name: 'Software bay',
    backdrop: { scene: 'core' },
    arrival: 'The software bay, where Kite has the design console up.',
    objective: 'Keep the air moving whichever rail fails.',
    things: [
      { id: 'kite', label: 'Kite', opens: 'kite-plan' },
      { id: 'kite-why', label: 'Kite: one more question', opens: 'kite-why', wrongPathOnly: true,
        shownWhen: products => products.design.meetsCard === true && !(right(products.design.why) || plan.saysWhy(latestPlan(products))) },
      { id: 'console', label: 'Design console', opens: 'console' },
      // The rack holds the air instrument under its controls, so each setting and the run it gives are seen together.
      { id: 'rack', label: 'Controller rack', opens: 'controller-rack', shownWhen: products => latestPlan(products) !== null },
      { id: 'notebook', label: 'Notebook', opens: 'notebook' },
    ],
    talks: {
      'kite-plan': {
        speaker: 'kite',
        script: [
          { id: 'plan-rail', speaker: 'kite', text: 'Where does the spare controller run?', unrecorded: true,
            answer: chooseBlank(railBlank, 'The spare controller runs on') },
          { id: 'plan-reason', speaker: 'kite', text: 'Why there?', unrecorded: true, answer: chooseBlank(reasonBlank) },
          {
            id: 'plan-commit', speaker: 'kite', text: 'Ready?', unrecorded: true,
            answer: {
              kind: 'say', label: 'Tell Kite',
              // A revised plan is added after the first, which stays on record.
              save(products) {
                const rail = planChoice(railBlank, products)?.choice;
                const reason = planChoice(reasonBlank, products)?.choice;
                if (rail && reason) products.design.plans = [...(products.design.plans ?? []), { rail, reason }];
              },
              done: products => latestPlan(products) !== null,
            },
          },
        ],
      },
      'kite-why': {
        speaker: 'kite',
        script: [{
          id: 'why', speaker: 'kite', text: design.why.prompt, unrecorded: true,
          answer: {
            kind: 'choose', prompt: 'Your answer', choices: design.why.choices,
            value: products => products.design.why, save: (products, answer) => { products.design.why = answer; },
            done: products => right(products.design.why),
          },
        }],
      },
    },
    beats: [
      {
        id: 'plan', thing: 'kite', concept: 'view',
        kite: {
          todo: 'Tell me your plan before anything changes.',
          showed: unrecorded('Plan noted. The controller rack is live.'),
          see: 'The console shows where each part runs, and nothing reacts until you say your plan.',
          yours: 'Weigh what Engineering found.',
          why: 'A plan made before trying shows whether your reasoning or luck made the design pass.',
        },
        followUps: ['why-rail', 'host', 'view-system'],
        done: products => latestPlan(products) !== null,
      },
      {
        id: 'plug', thing: 'rack', concept: 'redundancy',
        kite: {
          todo: 'Plug in as your plan says, then cut each rail.',
          showed: unrecorded('The air holds on either cut. Two copies help only when no single fault reaches both.'),
          see: 'Each controller has a plug and a socket on each rail.',
          why: 'Only the design, not the plan, is what the instrument can run.',
        },
        retry: { when: products => products.design.optionId === 'as-found' && latestPlan(products)?.rail === 'RailA',
          text: 'Your plan keeps both on one rail. Read the instrument; you can tell me a revised plan.' },
        followUps: ['host', 'view-system', 'component'],
        // The rack holds the air instrument, whose buttons are the card's cuts.
        shows: src => [...rackShows({ moved: { unit: 'spare', socket: 'RailB' } }), ...cutLabels, src.passiveRunSentence],
        // The air holds on either cut only once the student has cut each rail on their own design.
        done: products => separateRails(products.design.optionId) && products.design.meetsCard === true &&
          cutIds.every(id => (products.design.runs ?? []).some(run => run.optionId === products.design.optionId && run.stimulusId === id)),
      },
      {
        id: 'readiness', thing: 'rack', concept: 'readiness',
        kite: {
          todo: unrecorded('Now choose how the spare controller is kept.'),
          showed: unrecorded('Both deciding is active redundancy, a warm spare passive redundancy: the first waits less and draws more power. Which you keep is yours.'),
          see: 'The second controller can wait until the first goes silent, or decide every cycle beside it.',
          yours: 'Weigh how soon a command must reach the fans against the power of two working controllers.',
          why: 'How ready it is decides how long the fans wait after a cut.',
        },
        followUps: ['heartbeat', 'watt', 'component'],
        shows: src => rackShows({ kept: src.keptActive }).slice(-1),
        done: products => products.design.controlsChosen.includes('readiness'),
      },
      {
        id: 'timeout', thing: 'rack', concept: 'heartbeat',
        kite: {
          todo: unrecorded('The heartbeat timeout is how long the spare waits on a silent primary. Try a few.'),
          showed: unrecorded('Shorter looks free here, but a late heartbeat would wake the spare while the primary runs. The simulator never delays one, so that cost is argued, not measured.'),
          see: 'With a warm spare the rack has a dial: the heartbeat timeout.',
          yours: 'Compare the wait the instrument measures against the cost it cannot measure.',
          why: 'The timeout moves how long the fans wait, so it is part of your decision.',
        },
        followUps: ['heartbeat', 'tick', 'instrument'],
        shows: src => rackShows({ timeout: src.timeoutTried }).slice(-2),
        // Not needed for Design to be done: it closes once tried, with both deciding (no dial), or once the student has
        // gone on to the captain.
        done: products => products.design.controlsChosen.includes('timeout') || products.design.controls?.readiness === 'active' ||
          products.decide.record !== null,
      },
      {
        id: 'why', thing: 'kite-why', concept: 'architecture', wrongPathOnly: true,
        // A plan that gave the right reason has said why already: this student never meets the question.
        skipWhen: products => plan.saysWhy(latestPlan(products)),
        kite: {
          todo: 'Answer my question.',
          showed: 'You said why it passes.',
          see: 'Your plan gave another reason, so I ask why the design passes.',
          yours: 'Weigh what changed between the design as found and yours.',
          why: 'A design that passes for a reason you cannot say may pass by accident.',
        },
        followUps: ['run', 'failure', 'host'],
        done: products => right(products.design.why),
      },
    ],
    leave: { label: 'Report to the captain' },
  };

  // ---------------------------------------------------------------- Bridge again (Decide)
  // The captain's questions and the student's answer keys: new on-screen lines (to record with the story script).
  const captainLines = {
    changed: 'The air holds now. What did you change?',
    tellHim: 'Tell him',
    another: 'Is there another way that holds?',
    showTable: 'Show him the table',
    cost: 'What does your way cost us?',
    answer: 'Answer',
    costLabel: 'Your answer, with a number from your row',
    noCost: 'Write the cost you accept.',
    askForNumber: 'Which number in your row shows this cost? Add it to your answer.',
    evidence: 'How do you know it works?',
    revisit: 'When would you change your mind?',
    build: 'Then that’s the plan. Kite, build it.',
  };
  const designName = products => content.options.find(option => option.id === products.design.optionId)?.label ?? '';
  const ownNumbers = products => tableOf(products).rows.find(row => row.isYours).cells
    .map(cell => cell.value).filter(value => /\d/.test(String(value)) && !/stops/.test(String(value)));
  // The review cites the crew's words the student heard on the bridge: the notebook's clues, pinned as they were heard.
  const completeRecord = (products, voyage, heard) => {
    const { startingDesign, measure, airReadout, sheetEntriesFor } = kit();
    const table = tableOf(products);
    const { costAsked: _asked, ...kept } = draftOf(products);
    const startingModel = products.design.model ?? startingDesign();
    products.decide.record = kept;
    products.decide.draft = null;
    products.design.model = withReview(startingModel, {
      exercise: content, record: kept, quotes: heard ? pinnedQuotes(heard.scenario, heard.view.pins) : [],
      measurements: content.stimuli.map(stimulus => airReadout(measure(startingModel, { stimulusId: stimulus.id }), startingModel).sentence),
    });
    if (voyage) voyage.sheet = appendEntries(voyage.sheet, sheetEntriesFor(table));
    products.decide.sheetWritten = true;
  };
  const bridgeAgain = {
    id: 'bridge-again', step: 'decide', name: 'Bridge again',
    backdrop: { scene: 'bridge' },
    arrival: 'The bridge: the captain wants your decision before Kite builds it.',
    objective: 'Answer the captain, and your answers become the decision record.',
    things: [
      { id: 'captain', label: 'Captain Minho Ko', opens: 'captain-record' },
      { id: 'notebook', label: 'Notebook', opens: 'notebook' },
    ],
    talks: {
      'captain-record': {
        speaker: 'captain',
        script: [
          {
            id: 'changed', speaker: 'captain', text: captainLines.changed, unrecorded: true,
            // The student tells him the design by its name in the table he is about to see.
            answer: { kind: 'say', label: captainLines.tellHim, said: designName, save: products => keepDraft(products, {}),
              done: products => products.decide.draft !== null || products.decide.record !== null },
          },
          {
            id: 'another', speaker: 'captain', text: captainLines.another, unrecorded: true,
            // The table is the notebook's page of designs, which opens beside the talk.
            answer: { kind: 'say', label: captainLines.showTable, opensNotebook: 'designs', save: products => keepDraft(products, { tableShown: true }),
              done: products => products.decide.draft?.tableShown === true || products.decide.record !== null },
          },
          {
            id: 'cost', speaker: 'captain', text: captainLines.cost, unrecorded: true,
            answer: {
              kind: 'write', label: captainLines.costLabel, placeholder: record.cost.placeholder, submitLabel: captainLines.answer,
              chips: ownNumbers,
              value: products => products.decide.record?.cost ?? products.decide.draft?.cost ?? '',
              problems: (text, products) => (!text.trim() ? [captainLines.noCost]
                : citesOwnNumber(text, tableOf(products)) ? [] : [captainLines.askForNumber]),
              save: (products, text) => keepDraft(products, { cost: text.trim() }),
              done: products => Boolean((products.decide.record ?? products.decide.draft)?.cost),
            },
          },
          {
            id: 'evidence', speaker: 'captain', text: captainLines.evidence, unrecorded: true,
            answer: {
              kind: 'pick-runs', prompt: record.evidence.prompt,
              choices: products => runChoices(content, products, products.design.optionId),
              value: products => products.decide.evidenceRun,
              save(products, answer) {
                products.decide.evidenceRun = answer;
                const run = runChoices(content, products, products.design.optionId).find(item => item.id === answer.choice);
                keepDraft(products, { evidenceRun: { id: run.id, label: run.label, correct: run.correct } });
              },
              done: products => right(products.decide.evidenceRun),
            },
          },
          {
            id: 'revisit', speaker: 'captain', text: captainLines.revisit, unrecorded: true,
            answer: {
              kind: 'pick-conditions', prompt: record.revisitLegend, submitLabel: captainLines.answer,
              choices: products => revisitChoices(content, products.design.optionId),
              value: products => (products.decide.record ?? products.decide.draft)?.revisitIf ?? [],
              problems: (ids, products) => recordProblems({ ...draftOf(products), revisitIf: ids }, content, products),
              // The last answer completes the record: the sheet gets the student's row, the design its review.
              save(products, ids, voyage, heard) {
                keepDraft(products, { revisitIf: ids });
                completeRecord(products, voyage, heard);
              },
              done: products => products.decide.sheetWritten === true,
            },
          },
          { id: 'build', speaker: 'captain', text: captainLines.build, unrecorded: true },
        ],
      },
    },
    beats: [
      {
        id: 'answer-captain', thing: 'captain', concept: 'trade-off',
        kite: {
          todo: 'Answer with your own numbers.',
          showed: 'Your cost has its number.',
          see: 'The captain asks what you changed, what it costs and how you know.',
          yours: 'Weigh what your design gives up against the other design that also holds.',
          why: 'A cost with a number can be checked by the next person.',
        },
        followUps: ['watt', 'tick', 'record'],
        // The table is the notebook's page, which repeats what is measured; the chips are the student's own numbers.
      shows: src => [designName(src.products), ...src.costChips],
        done: products => Boolean((products.decide.record ?? products.decide.draft)?.cost),
      },
      {
        id: 'record', thing: 'captain', concept: 'decision-record',
        kite: {
          todo: 'Finish his questions.',
          showed: 'Your answers are now a decision record.',
          see: 'The captain’s last questions finish the record.',
          yours: 'Weigh which of your runs tested your own design, and which failures it cannot survive.',
          why: 'A decision whose limits are written down can be revisited before it fails.',
        },
        retry: { when: products => products.decide.evidenceRun?.correct === false, text: 'Read the note under your run, then choose a run of your own design.' },
        followUps: ['record', 'run', 'check'],
        done: products => products.decide.record !== null && products.decide.sheetWritten === true,
      },
    ],
    leave: { label: 'Go to the drill' },
    talkBack: 'Back to the bridge',
  };

  // ---------------------------------------------------------------- The drill (Guard)
  const drill = {
    id: 'drill', step: 'guard', name: 'The drill',
    backdrop: { scene: 'blackout' },
    arrival: 'Engineering, an hour later: your design is built, and Mara wants a drill.',
    objective: 'Make sure the ship runs what you decided.',
    things: [
      { id: 'mara', label: 'Mara Chawla', opens: 'mara-drill' },
      // Kite's patch is a panel beside the record, so it follows the people.
      { id: 'kite', label: 'Kite’s patch', opens: 'patch-review' },
      { id: 'breakers', label: 'Breaker panel', opens: 'drill-breakers' },
      { id: 'notebook', label: 'Notebook', opens: 'notebook' },
    ],
    talks: {
      'mara-drill': {
        speaker: 'engineer',
        script: [{ id: 'drill', speaker: 'engineer', text: 'My drill first: I stop the primary’s program.', unrecorded: true }],
      },
    },
    beats: [
      {
        id: 'broken-line', thing: 'kite',
        kite: {
          todo: 'Mark the line my patch breaks.',
          showed: 'That is the line.',
          see: 'I say what I built, beside your decision record.',
          yours: 'Weigh each line of your record against what the patch changes.',
          why: 'A patch is only safe if every decision it touches still holds.',
        },
        retry: { when: products => products.guard.brokenLine?.correct === false, text: 'Read the note under your mark, then compare the patch with your decision line.' },
        followUps: ['patch', 'record', 'host'],
        shows: src => patchShows(guard, src.drillWords, src.recordLines),
        done: products => right(products.guard.brokenLine),
      },
      {
        // Kite rings the breaker panel, where Mara's drill is run.
        id: 'mara-drill', thing: 'breakers',
        kite: {
          todo: 'Watch Mara’s drill on the breaker panel.',
          showed: 'Mara’s drill passed.',
          see: 'Mara runs the drill she ran yesterday.',
          why: 'A drill that passes says only that the ship survives what the drill does.',
        },
        followUps: ['check', 'patch', 'failure'],
        // A student who pulls first has gone past the drill; Kite does not send them back to it.
        done: products => products.guard.checks.length > 0 || products.guard.done === true,
      },
      {
        id: 'pull', thing: 'breakers',
        kite: {
          todo: { text: guard.checkQuestion, recorded: true },
          showed: 'Your pull caught my patch.',
          see: 'The breaker panel can pull rail A, rail B, or each rail in turn.',
          yours: 'Weigh which pull causes the failure your alarm names.',
          why: 'Only a check that can fail protects the decision.',
        },
        retry: { when: products => products.guard.checks.some(run => run.passed && run.checkId !== 'drill' && run.checkId !== 'each-rail'),
          text: 'A pass means the pull never caused the failure. Read what it missed, then pull another.' },
        followUps: ['check', 'patch', 'failure'],
        shows: src => breakerGuardShows(src.drillWords, guard),
        // A pull that failed caught the patch: each rail in turn, or the narrower pull of the shared rail (D4).
        done: products => caught(products) || products.guard.done === true,
      },
      {
        id: 'repair', thing: 'breakers', concept: 'as-built',
        kite: {
          todo: 'Ask me to repair it.',
          showed: 'Caught and repaired.',
          see: 'The panel shows where my patch failed.',
          why: 'A repair is checked with the same pulls that caught the fault.',
        },
        followUps: ['check', 'patch', 'record'],
        done: products => products.guard.done === true,
      },
    ],
    leave: { label: content.finished.text },
    talkBack: 'Back to the drill',
  };

  return [bridge, engineering, softwareBay, bridgeAgain, drill];
}

// Dead Air on one board, phases 2 and 3: every line the student reads or hears, as data (design section 25). Pure
// data with no imports, so the board's beats can use the lines without loading the Studio's engine. The logic that
// chooses among them is dead-air-board-phases.mjs; docs/stargazer-exercise-1-script.md is generated from both.

const line = (id, speaker, text, does) => ({ id, speaker, text, ...(does && { does }) });
const kite = (id, text, does) => line(id, 'Kite', text, does);
const ask = (id, kind, question, answer) => ({ id, kind, ask: line(`${id}-ask`, 'Student', question), answer });
/** A line that names an instrument of the deck: on a short window the deck shows that instrument's page with it. */
const onDeck = (deck, item) => ({ ...item, deck });
/** A line that asks for a design control under Kite's words: the board marks that control until it is used. */
const asks = (control, item) => ({ ...item, control });
/**
 * A hint in three strengths; `decks` names the instrument a strength's words name, if any, and `controls` the design
 * control a strength asks for.
 */
const hint = (id, nudge, where, show, decks = {}, controls = {}) => {
  const strength = (name, text) => {
    const said = decks[name] ? onDeck(decks[name], kite(`${id}-${name}`, text)) : kite(`${id}-${name}`, text);
    return controls[name] ? asks(controls[name], said) : said;
  };
  return { nudge: strength('nudge', nudge), where: strength('where', where), show: strength('show', show) };
};

/**
 * Every line of phases 2 and 3 and the ending. `{placeholders}` are filled from the student's own runs. `does` is what
 * the student does or what the screen shows while the line is said. `deck` (onDeck) is the instrument a line names:
 * 'criterion' (the table of needles), 'air' (the air strip, its timeline of who was on duty) or 'pins' (Mara's pins);
 * on a short window the deck turns to that page as the line is shown (board-deck.mjs). `control` (asks) is the design
 * control a line asks for: 'move' (Move a part), 'timeout' (the dial) or 'readiness' (the switch). Questions to the student are
 * marked by the ledger (dead-air-board-phases-ledger.mjs), which also says what each one needs.
 */
export const script = {
  // Phase 1's lines are dead-air-board.mjs's beats; the one held here is part of the guess comparison there.
  phase1: {
    compared: {
      // When three or more of the parts the student picked kept their power: none is named.
      'kept-power-many': kite('p1-kept-power-many', 'Everything else you picked kept its power: none of it runs on the rail A computer.'),
    },
  },
  phase2: {
    opening: [
      kite('p2-open', 'We know what broke in the jump. Before we change anything, let’s find out what a fix must achieve. The captain and Mara are waiting.',
        'The strip moves to Requirements. The student picks whom to talk to first; the talk opens on the bench under the diagram.'),
    ],
    talks: {
      captain: {
        opening: [
          line('cap-open-1', 'Captain', 'Since the jump, our whole crew has been on reserve air. I sealed those cabins myself.'),
          line('cap-open-2', 'Captain', 'I’m not opening them until I know the air will hold. So ask me anything. I’d rather lose an hour now than guess.',
            'Three questions appear under his words, to ask in any order.'),
        ],
        questions: [
          ask('cap-q-never', 'need', 'What must never happen again?', [
            line('cap-a-never', 'Captain', 'The air stopping. Things break out here, one at a time. Whatever breaks next, the fans keep going.'),
          ]),
          ask('cap-q-know', 'evidence', 'How will you know a fix works?', [
            line('cap-a-know', 'Captain', 'Yesterday Mara ran a drill, it passed, and I signed off. Today the same ship lost its air.'),
            line('cap-a-know-2', 'Captain', 'So show me a test that would have failed yesterday. That’s how I’ll know.'),
          ]),
          ask('cap-q-build', 'build', 'What would you like me to build?', [
            line('cap-a-build', 'Captain', 'That’s not mine to say. If I pick something, people build it because I’m the captain. Work out what’s right and walk me through it.'),
          ]),
        ],
        closing: [line('cap-close', 'Captain', 'Bring me what you come up with. I’ll read it before anyone touches the ship.')],
      },
      mara: {
        opening: [
          line('mara-open-1', 'Mara', 'Before you start, two things aren’t up for discussion. They’re mine, so I’m pinning them on your board.'),
          line('mara-pin-power', 'Mara', 'Life support’s rail computers get five watts between them. Every watt on the rails is budgeted, and that budget is mine.',
            'A pin with Mara’s name appears on the two rail computers: at most 5 W. The student answers “And the second?”'),
          line('mara-pin-reserve', 'Mara', 'And nothing more runs on the reserve computer. It’s rated for the sensor and the fans. If it browns out, the fans stop with it.',
            'A second pin appears on the reserve computer: the sensor and the fans only. Three questions appear under her words.'),
        ],
        questions: [
          ask('mara-q-build', 'build', 'What would you build?', [
            line('mara-a-build', 'Mara', 'I’d run both controllers all the time, both deciding. Then there’s no takeover to wait for. I haven’t measured what that costs, so check it.',
              'A note with Mara’s idea, “both deciding”, appears as a chip beside her pins.'),
          ]),
          ask('mara-q-never', 'need', 'What must not happen again?', [
            line('mara-a-never', 'Mara', 'A spare sitting there while the air stops. I tested it yesterday, it passed, and we all relaxed. I’d only tested the easy case.'),
          ]),
          ask('mara-q-know', 'evidence', 'How would you check a fix?', [
            line('mara-a-know', 'Mara', 'With a drill, like yesterday’s, but rougher. Yesterday I just stopped the primary’s program. The jump cut power to its whole computer.'),
            line('mara-a-know-2', 'Mara', 'Break what the jump broke, and then whatever else can break.'),
          ]),
        ],
        closing: [line('mara-close', 'Mara', 'Go on. And if my idea’s any good, the simulation will show it.')],
        // When the student did not ask what she would build, she volunteers her idea: no question is a gate.
        // When the student adds the reserve computer's power to the drill: the one fault no design survives.
        reserve: [line('mara-reserve', 'Mara', 'If the reserve goes, the fans have no power, and no software survives that. That’s why it has its own battery.',
          'The sentence above your scenarios adds: assumes the reserve computer has power.')],
        closingIdea: [line('mara-close-idea', 'Mara', 'One more thing. Run both controllers all the time, both deciding every cycle. I’ll stick that idea on your board.',
          'A note with Mara’s idea, “both deciding”, appears as a chip beside her pins.')],
      },
    },
    // After both talks, before the scenarios: four cards of what the crew said, each sorted into Need, Technical
    // constraint or Idea (sections 10 and 14). Each card carries what was said, whether or not the student asked for it.
    // The group id `limit` is saved with the board (`crit.sorted`), so it keeps its old name; on screen it is a
    // technical constraint, and "limit" means only the number of ticks in the student's scenarios.
    sort: {
      intro: kite('sort-intro', 'A need is what someone wants. A technical constraint isn’t ours to change. An idea is one way to a fix. Sort what you heard.',
        'Four cards under Kite’s words, each with three keys: Need, Technical constraint, Idea.'),
      cards: [
        { id: 'never-again', group: 'need', text: 'The air must never stop again.' },
        { id: 'five-watts', group: 'limit', text: 'At most 5 watts on the rail computers.' },
        { id: 'reserve-only', group: 'limit', text: 'Only the sensor and the fans on the reserve computer.' },
        { id: 'both-deciding', group: 'idea', text: 'Both controllers deciding.' },
      ],
      groups: { need: 'Need', limit: 'Technical constraint', idea: 'Idea' },
      // For a card placed in the wrong group: the line of the group it belongs to. The card stays to be placed again.
      feedback: {
        need: kite('sort-need', 'That one is what someone wants from the ship, however we build it. That makes it a need.'),
        limit: kite('sort-limit', 'That one we can’t change; every fix must live with it. That makes it a technical constraint.'),
        idea: kite('sort-idea', 'Both deciding is one way to fix it, not something the fix must achieve. That makes it an idea.'),
      },
      done: kite('sort-done', 'That’s all four. A need we have to meet, a technical constraint we have to live with, and an idea we’re free to turn down.'),
      // After the summary and "Go on", before the table opens: what the captain's need becomes, one line a page (as one
      // page the two would pass 40 words).
      requirement: [
        kite('sort-requirement-1', 'We turn the captain’s need into requirements. A functional requirement says what the ship shall do: move the air.'),
        kite('sort-requirement-2', 'A quality attribute requirement says how well: the air shall keep moving when a part breaks. That one we still have to write.'),
      ],
    },
    criterion: [
      onDeck('criterion', kite('crit-intro', '“Never again” can’t fail a run. So let’s build scenarios that can: each one fault, under one condition, and what the ship shall still do.',
        'The sentence and table of your scenarios appear on the bench under the diagram.')),
      kite('crit-failures', 'A fault is the cause: a part breaks. The failure is what the crew gets: no air. First, press each part that could break.',
        'The student selects parts in the Deployment view, or in the list beside it, and adds each as “this fails”. Each becomes a column of the table.'),
      kite('crit-conditions', 'Second, the conditions: like yesterday’s drill, yours runs on a calm ship.', 'The table’s one row reads “A calm ship”.'),
      onDeck('air', kite('crit-measure', 'Third, what we measure: how long the error lasts. The error is the wrong state inside: the fans get no commands. Bracket that gap.',
        'The jump’s run is on the air strip. The student drags a bracket from one command to the next point that matters to them.')),
      onDeck('air', kite('crit-limit', 'Last, the limit: how many ticks may the fans go without a command? Press the last square in which the air still moves.',
        'The student marks a tick on the strip; the sentence shows the limit in ticks.')),
      // Two lines, said as one stop; why the ship as it was must fail is the beat's “Why?” (dead-air-board.mjs).
      onDeck('criterion', kite('crit-try', 'Now try your scenarios on the ship as it was.')),
      onDeck('criterion', kite('crit-try-2', 'A fault can strike at different times. The board reports the longest wait it measured for each scenario.',
        'The student presses “Try them on the ship as it was”. Each needle shows the longest wait measured in that scenario.')),
    ],
    // When the student points at something the drill cannot break by itself.
    notBreakable: kite('crit-not-breakable', '{Part} could fail too, but this drill can only cut a computer’s power, or stop the primary’s or the watchdog’s program.'),
    selfCheck: {
      catches: [
        onDeck('criterion', kite('sc-catches-1', 'The ship as it was fails. With rail A down, the fans went up to {ticks} ticks without a command; your limit is {limit}.')),
        onDeck('criterion', kite('sc-catches-2', 'So these scenarios would have caught it before the jump. Now show the captain.', 'The student presses “Show the captain”.')),
      ],
      'misses-yesterday': [
        kite('sc-misses-yesterday', 'You chose yesterday’s drill, and the ship as it was passes it again: the spare took over within {ticks} ticks.'),
        kite('sc-misses-yesterday-2', 'Yesterday’s drill passed too, before the jump. What failed during the jump?'),
      ],
      'misses-other': [
        onDeck('criterion', kite('sc-misses-other', 'The ship as it was passes your scenarios: its longest wait was {ticks} ticks. None of your faults is the one from the jump.')),
      ],
      'limit-lets-it-pass': [
        kite('sc-limit-passes', 'The ship as it was passes. With rail A down the fans went up to {ticks} ticks without a command, and your limit allows {limit}.'),
        onDeck('air', kite('sc-limit-passes-2', 'Look on the strip at when the air stopped, counted from the last command.')),
      ],
      'too-long': [
        onDeck('air', kite('sc-too-long', 'The ship as it was fails, so your scenarios would catch it. But on the strip, the air stopped {coast} ticks after the last command.')),
        kite('sc-too-long-2', 'Your limit allows {limit}. A fix could pass it with the air already still.'),
      ],
      'too-strict': [
        onDeck('air', kite('sc-too-strict', 'The ship as it was fails, good. But your limit is {limit} ticks, and the air kept moving for {coast}.')),
        onDeck('criterion', kite('sc-too-strict-2', 'A tighter limit is a fair thing to want, and it has a price we’ll see later. For your scenarios, mark what the air allows.')),
      ],
      // Rail A is not among the faults, and a drill the student chose is over the limit: the ship as it was fails, elsewhere.
      'fails-elsewhere': [
        onDeck('criterion', kite('sc-fails-elsewhere', 'The ship as it was fails your scenarios, but not at rail A: one of your drills went {ticks} ticks, over your limit of {limit}.')),
        kite('sc-fails-elsewhere-2', 'None of your faults is the one from the jump. What broke during the jump?'),
      ],
      'no-failures': [kite('sc-no-failures', 'Pick at least one fault first, so the drill has something to break.')],
      'no-limit': [onDeck('air', kite('sc-no-limit', 'Mark the limit on the jump’s strip first, so the run has a number to fail.'))],
    },
    captainsReading: {
      covers: [
        line('cr-covers', 'Captain', 'Either rail, or a program, and the air keeps moving. Good. That’s what I asked for, and now we can actually test it.'),
        kite('cr-after', 'He signed it off. Now we change the ship until it passes.', 'The student presses “On to the design”.'),
      ],
      missing: {
        'rail-a': line('cr-missing-rail-a', 'Captain', 'In the jump it was rail A. I don’t see rail A in here.'),
        'rail-b': line('cr-missing-rail-b', 'Captain', 'This covers rail A. And if the other rail goes?'),
        'program-stop': line('cr-missing-program', 'Captain', 'And the program stopping, like in yesterday’s drill? Keep that in. I don’t want the fix to break the one thing that worked.'),
      },
      fix: kite('cr-fix', 'Add what he asked for, then try them on the ship as it was again.'),
    },
  },

  phase3: {
    steps: {
      'either-rail': {
        opening: [
          onDeck('criterion', kite('s1-open', 'Your scenarios are the table under the diagram. Run my scenarios tries them all and puts a needle in every cell.',
            'The strip moves to Design. Your scenarios’ table, with its needles, and Mara’s pins stay on the bench.')),
          asks('move', kite('s1-reveal', 'You can now move parts in the Deployment view: drag one onto another computer, or use Move a part, under my words.',
            'Kite highlights the Deployment view. The primary and the watchdog can now be dragged; Move a part moves those two and the warm spare. The sensor, the cabin air and the fans stay.')),
        ],
        feedback: {
          'one-rail': [kite('f1-one-rail', 'Both controllers and the watchdog still share one computer, so one rail takes them all: {ticks} ticks without a command.')],
          'spare-only': [
            kite('f1-spare-only-1', 'The spare is off the primary’s rail now, so you expected it to take over. With {rail} down: {ticks} ticks.'),
            kite('f1-spare-only-2', 'It had power and never took over. In the Availability view, find who wakes a spare. Where does that part run?'),
          ],
          'watchdog-only': [
            kite('f1-watchdog-only-1', 'You moved the watchdog, so it kept its power and noticed the primary go quiet. Still, with {rail} down, the fans went {ticks} ticks.'),
            kite('f1-watchdog-only-2', 'Look at the Deployment view: where was the spare it tried to wake?'),
          ],
          other: [kite('f1-other', 'With {rail} down, the fans went {ticks} ticks without a command, over your limit of {limit}. Look at what else ran on that rail’s computer.')],
          passes: [
            onDeck('criterion', kite('f1-passes-1', 'Every needle is inside your limit: the longest wait was {worst} ticks.')),
            kite('f1-passes-2', 'That shows it survives these drills, not everything.'),
          ],
          'passes-after-spare-only': [
            kite('f1-passes-watchdog-lesson', 'This time the watchdog runs beside the spare. A spare helps only if whoever wakes it survives the same fault.'),
          ],
        },
        contrast: {
          offer: kite('c-offer', 'Want to see the run you skipped? The same design, with the watchdog left on the primary’s rail.',
            'Two buttons: “Run it” and “No, go on”. The run does not change the student’s design.'),
          result: kite('c-result', 'Left on the primary’s rail, the watchdog never woke the ready spare: {ticks} ticks when {rail} failed.'),
        },
        next: { act: 'Go on' },
      },
      'after-jump': {
        opening: [
          line('s2-malik-1', 'Malik', 'Once the drive’s back, we’re jumping again. And things go wrong right after a jump, so test for that.',
            'Malik’s remark appears under Kite’s words, with his portrait. The student presses “Show me the log”.'),
          line('s2-malik-2', 'Malik', 'The log: right after the jump, the link between the rail computers stalled. Messages across it arrived a few ticks late.',
            'The log opens under Malik’s remark: the link between the two rail computers, stalled for four ticks just after the jump. Nothing else failed.'),
          kite('s2-kite-condition', 'That’s a condition: nothing broke, messages ran late. Add “just after a jump” to your conditions.',
            'Under Malik’s remark, “Add “just after a jump”” adds a second row to the table.'),
        ],
        conditionAdded: [
          asks('timeout', kite('s2-reveal-timeout', 'The watchdog’s timeout is now a dial under my words: the silent ticks it waits before waking the spare.',
            'The timeout dial appears under Kite’s words. The student can set it from 2 to 8 ticks.')),
          onDeck('criterion', kite('s2-run-again', 'Run your scenarios with the new condition before you change anything.')),
        ],
        feedback: {
          'condition-first': [kite('f2-condition-first', 'Add “just after a jump” to your conditions first, so the run includes Malik’s stall.')],
          'jump-untouched': [kite('f2-untouched', 'Same design, new condition. Just after a jump, with {rail} down, the fans went {ticks} ticks: nothing took over.')],
          'jump-untouched-reveal': [
            onDeck('air', kite('s2-reveal-timeline', 'The duty row has the answer: who was on duty when {rail} failed?',
              'Kite highlights the rows of who was on duty under the run. They show a takeover during the stall, before the rail fails.')),
          ],
          'too-short': [
            kite('f2-too-short-1', 'With a shorter timeout, the stall looked like a stopped primary: the watchdog woke the spare and stood the primary down.'),
            onDeck('air', kite('f2-too-short-2', 'Then {rail} failed and took the spare and its watchdog. Nothing was left to wake the primary: {ticks} ticks.')),
          ],
          // A timeout too long: the scenario that breaks is the primary's program stopping just after a jump, which
          // the third line names; when another scenario breaks, the line of 'too-long-elsewhere' names it instead.
          'too-long': [
            kite('f2-too-long-1', 'A longer timeout rides out the late heartbeats: no false alarm.'),
            kite('f2-too-long-2', 'But the watchdog counts from the last heartbeat it hears, and after a jump those arrive late.'),
            onDeck('criterion', kite('f2-too-long-3', 'With the program stopped, the fans went up to {ticks} ticks.')),
          ],
          'too-long-elsewhere': [onDeck('criterion', kite('f2-too-long-where', '{Where}, the fans went up to {ticks} ticks.'))],
          passes: [onDeck('criterion', kite('f2-passes-1', 'Every needle passes, on a calm ship and just after a jump. The longest wait was {worst} ticks.'))],
          'passes-one-side': [kite('f2-passes-try', 'Curious what a longer timeout does? Try one; you can always set this back.')],
          'passes-both-sides': [kite('f2-passes-between', 'Shorter, a stall looks like a stopped primary; longer, the air waits. A timeout of {timeout} sits between the two.')],
        },
        next: { act: 'Go on' },
      },
      // The third step (wording of 23 December, section 9): the pass with the jump's condition opens it, the captain
      // asks for four ticks, and the student measures both designs against that wish before recommending one.
      'how-ready': {
        opening: [
          // Only when the longest wait is the limit itself.
          kite('s3-margin', '{worst} ticks against a limit of {limit}: inside, with no margin.'),
          line('st-captain', 'Captain', '{limit} ticks is cutting it close. I’d sleep better at four ticks or less. Can you do that? And what would it cost us?'),
          asks('readiness', onDeck('criterion', kite('s3-wish', 'His four ticks are a need, not a requirement yet: a second gauge holds them. The spare’s readiness is now a switch, beside Mara’s idea.',
            'A white mark at 4 ticks appears on each needle, and the readiness switch with Mara’s note beside it.'))),
          asks('timeout', kite('s3-ask', 'Try the dial, try her idea, and find out what four ticks would cost.')),
        ],
        feedback: {
          // A warm spare that passes, the first time in this step: why it cannot reach four ticks.
          'wish-warm': [kite('st-warm', 'This warm spare waits up to {worst} ticks, over the captain’s four. Before it serves, the watchdog must notice and the spare must start.')],
          // A warm spare whose shorter timeout fails one of the student's scenarios just after a jump.
          'wish-fails-scenario': [onDeck('criterion', kite('st-warm-fails', 'On a calm ship that waits {calmWorst} ticks, still over four, and just after a jump it fails one of your scenarios: {ticks} ticks.'))],
          // A later warm spare that passes, before both deciding was tried.
          'passes-untried': [kite('f3-passive-untried', 'Still a warm spare: {worst} ticks, {watts} watts. Try Mara’s idea too, so you have both numbers.')],
          // A later warm spare that passes, once both deciding was tried.
          passes: [
            onDeck('pins', kite('f3-passive-back', 'Back to the warm spare: {worst} ticks at most, {watts} watts. It passes your scenarios and both of Mara’s pins, not the captain’s four.')),
          ],
          // Both deciding that passes within the captain's four ticks: its watts, Mara's first reaction, and then (behind
          // “Go on”) what the sixth watt would cost and the recommendation.
          'active-over-power': [
            kite('f3-active-1', 'With both deciding, the second controller is already sending commands when the first fails: {worst} ticks at most.'),
            onDeck('pins', kite('f3-active-2', 'The price: {watts} watts, over Mara’s {limit}.', 'Mara’s power pin turns to “over”.')),
          ],
          'mara-reacts': [line('mara-own-idea', 'Mara', '{watts} watts. My own idea blows my own budget. Glad we measured before we built.')],
          'mara-sixth-watt': [line('mara-sixth-watt', 'Mara', 'I can find a sixth watt, but only from the jump drive’s charger. Every jump would take longer to charge.')],
          // Both deciding that passes but waits over four ticks: always a drill just after a jump in this design space.
          'wish-active-over': [onDeck('air', kite('st-active-over-wish', 'Both deciding still waits up to {worst} ticks just after a jump, over his four. The timeline shows who was on duty.'))],
          // After the crew's answer to the recommendation.
          done: [kite('f3-done', 'That’s the job: a design that passes every drill you set and every technical constraint the crew pinned.', 'One button: “Finish”.')],
        },
        bring: kite('st-bring', 'You have both numbers. Which design do you recommend? Your reason goes into the decision record, for the next engineer.',
          'Two choices: “Recommend the warm spare” and “Recommend both deciding”.'),
        answers: {
          passive: [
            line('rec-warm-captain', 'Captain', '{passiveTicks} ticks, and Mara keeps her watts. I asked for four, but not at the price of her budget. Agreed.'),
            line('rec-warm-mara', 'Mara', 'Thank you. {passiveWatts} watts, and the spare sleeps until it’s needed.'),
          ],
          active: [
            line('rec-active-captain', 'Captain', '{activeTicks} ticks is what I wanted, and slower jumps are a price I can live with. Do it.'),
            line('rec-active-mara', 'Mara', 'Then I move my pin to six watts, for the air loop only. It goes on the record.',
              'Mara’s power pin reads “at most 6 W, moved from 5 W” and holds.'),
          ],
        },
      },
    },
    outside: {
      'on-reserve': {
        say: line('out-reserve', 'Mara', 'Not on the reserve computer, please. It’s rated for the sensor and the fans, and {part} is neither.'),
        fix: onDeck('pins', kite('out-reserve-fix', 'Good instinct: there it would outlive either rail. Mara’s pin rules it out. Move {part} back onto a rail computer.')),
      },
      moved: {
        say: kite('out-moved', '{Part} now runs on {host}. In this exercise it stays on the reserve computer, beside the fans.'),
        fix: kite('out-moved-fix', 'Move {part} back onto the reserve computer.'),
      },
      gone: {
        say: kite('out-gone', '{Part} is gone from the design. The air loop needs every part, so I can’t run it like this.'),
        fix: kite('out-gone-fix', 'Press Undo until {part} is back.'),
      },
      extra: {
        say: kite('out-extra', '{Part} is new to this design. This exercise measures the air loop alone.'),
        fix: onDeck('criterion', kite('out-extra-fix', 'Remove {part}, then run your scenarios.')),
      },
    },
    hints: {
      'either-rail': {
        'one-rail': hint('h1-one-rail', 'One rail took both controllers. What would keep one of them alive?',
          'In the Deployment view, look at which computer each controller runs on.',
          'Start with the warm spare: move it onto the rail B computer, run your scenarios, and see what that alone changes.', { show: 'criterion' }, { show: 'move' }),
        'spare-only': hint('h1-spare-only', 'The spare was ready but never took over. Who decides that it should?',
          'In the Availability view, follow the heartbeat line to the watchdog. Then find its computer in Deployment.',
          'Move the watchdog onto the spare’s rail computer, then run your scenarios.', { show: 'criterion' }, { show: 'move' }),
        'watchdog-only': hint('h1-watchdog-only', 'The watchdog noticed. What did it have left to wake?',
          'In the Deployment view, find the warm spare’s computer.',
          'Move the warm spare onto the watchdog’s rail computer, then run your scenarios.', { show: 'criterion' }, { show: 'move' }),
        other: hint('h1-other', 'One drill still fails. What runs on the rail that drill takes down?',
          'In the Deployment view, look at the computer of the rail whose needle is over the limit.',
          'Put the primary on one rail, and the spare and the watchdog together on the other.', { where: 'criterion' }),
      },
      'after-jump': {
        'condition-missing': hint('h2-condition', 'Malik’s news changes the conditions your drills run in.',
          'The conditions are the rows of your table.',
          'Add “just after a jump” to your conditions.', { where: 'criterion', show: 'criterion' }),
        'jump-untouched': hint('h2-untouched', 'During the stall, nothing had failed. Why would the watchdog wake the spare?',
          'The heartbeat now crosses the cable that stalled. Compare the timeout on the dial with how late the log says messages were.',
          'The stall lasts 4 ticks. Set the timeout to wait longer than that, then run your scenarios.', { show: 'criterion' }, { where: 'timeout', show: 'timeout' }),
        'too-short': hint('h2-too-short', 'The watchdog woke the spare when nothing had failed. What did it mistake for a stopped primary?',
          'The heartbeats were late, not gone. Compare the timeout with how late they were in Malik’s log.',
          'The stall lasts 4 ticks. Set the timeout to wait longer than that, then run your scenarios.', { show: 'criterion' }, { show: 'timeout' }),
        'too-long': hint('h2-too-long', 'Now the watchdog waits patiently, even when the primary has really stopped.',
          'The timeout counts the silent ticks before the spare wakes, and the fans coast only so long.',
          'Lower the timeout one tick at a time, and run after each, until every needle passes again.', { show: 'criterion' }, { show: 'timeout' }),
      },
      'how-ready': {
        untried: hint('h3-untried', 'Mara has an idea she wants tried.', 'Her idea sits beside the readiness switch.',
          'Flip the switch to both deciding and run your scenarios.', { show: 'criterion' }, { where: 'readiness', show: 'readiness' }),
        'active-over-power': hint('h3-over-power', 'The waits are fine. Which technical constraint is not?', 'Look at Mara’s power pin.',
          'Flip the switch back to the warm spare and run your scenarios.', { where: 'pins', show: 'criterion' }, { show: 'readiness' }),
        // Both numbers measured, nothing to fix: the recommendation, in st-bring's words (phase3.steps['how-ready'].bring).
      },
      common: {
        // Before the first run of phase 3, whether or not a part was moved yet.
        'no-run': hint('h-no-run', 'Nothing has run here yet. Which of your drills do you expect the design to fail as it stands?',
          'Run my scenarios sits under my words. One run tries every one of your scenarios on the design as it stands.',
          'Press Run my scenarios, then read each needle against your limit: one over it names the drill to fix first.', { where: 'criterion', show: 'criterion' }),
        'not-run': hint('h-not-run', 'You changed the design since the last run. What does it do now?', 'Run my scenarios sits under my words.',
          'Press Run my scenarios and read the longest wait.', { where: 'criterion', show: 'criterion' }),
        // Its “show me” is the fix line of what is outside (script.phase3.outside).
        outside: { nudge: kite('h-outside-nudge', 'Part of the design is outside what the crew allows.'), where: kite('h-outside-where', 'Read what was said after your last run.') },
      },
    },
    debrief: {
      'single-point-of-failure': [kite('d-spof', 'In the jump, rail A was a single point of failure: one fault reached both controllers and the watchdog. Only Deployment showed it.')],
      // The scenario's stops, one page each with at most two new terms, in the order of the book's six parts.
      scenario: [onDeck('criterion', kite('d-scenario-1', 'Your scenarios have a full name: quality attribute scenarios. They are your quality attribute requirements for availability: staying in service when a part fails.'))],
      'scenario-parts': [onDeck('criterion', kite('d-scenario-2', 'In each scenario the fault is the stimulus, its column, and the condition is the environment, its row.'))],
      'scenario-measure': [onDeck('criterion', kite('d-scenario-3', 'The response is what the ship shall still do: keep the fans commanded. Your limit on the wait is the response measure.'))],
      'scenario-unsaid': [kite('d-scenario-4', 'Two parts stayed unsaid: the source, where the fault comes from, here the ship itself; and the artifact, the air loop it reaches.')],
      tactics: [kite('d-tactics', 'A tactic is one design decision for one quality. The heartbeat detects a fault; a second controller recovers before the error becomes a failure.')],
      independence: [
        kite('d-independence', 'You put the controllers on different rails. Redundancy needs independence: a spare helps only against faults it doesn’t share.'),
      ],
      'independence-watchdog': [kite('d-independence-watchdog', 'That includes whoever wakes it. With the watchdog on the primary’s rail, your run waited {ticks} ticks and nothing took over.')],
      // Independence beyond power. After the watchdog's line, which follows d-independence directly (“That includes
      // whoever wakes it”); a page of its own, since with d-independence it would pass 40 words.
      'independence-software': [kite('d-independence-software', 'Rails aren’t all that copies share. Both controllers run the same program, so one bug could stop both, and your drills can’t show that.')],
      'passive-active': [
        kite('d-passive-active', 'Keeping a warm spare is passive redundancy: only the primary works, and the spare waits for the watchdog’s word. Both deciding is active redundancy.'),
      ],
      // Said in place of d-passive-active when the student recommended both deciding, in two lines: as one, they would
      // pass the 25 words a spoken line may have.
      'active-passive': [
        kite('d-active-passive', 'Both deciding, your choice, is active redundancy: both work on every reading, so nothing has to take over.'),
        kite('d-active-passive-2', 'A warm spare is passive redundancy: only the primary works, and the spare waits for the watchdog’s word.'),
      ],
      'redundancy-numbers': [
        kite('d-passive-active-numbers', 'Measured on your ship: {passiveTicks} ticks at {passiveWatts} watts, against {activeTicks} ticks at {activeWatts} watts.'),
      ],
      'sensitivity-short': [
        kite('d-sensitivity', 'The timeout is a sensitivity point: the wait depends on it directly.'),
        kite('d-sensitivity-short', 'At a timeout of {shortTimeout}, late heartbeats looked like a stopped primary; then {rail} failing cost {ticks} ticks.'),
      ],
      'sensitivity-short-argued': [
        kite('d-sensitivity-alone', 'The timeout is a sensitivity point: the wait depends on it directly.'),
        kite('d-sensitivity-short-argued', 'Shorter would let a stall look like a stopped primary; you didn’t run that, so it’s argued.'),
      ],
      'sensitivity-long': [
        kite('d-sensitivity-long', 'At a timeout of {longTimeout}, a part stopping left the fans waiting {ticks} ticks.'),
        kite('d-sensitivity-chosen', 'Yours, {timeout}, sits between.'),
      ],
      'sensitivity-long-argued': [
        kite('d-sensitivity-long-argued', 'Longer would leave the fans waiting longer when a part stops; you didn’t run that, so it’s argued.'),
        kite('d-sensitivity-chosen-argued', 'Yours is {timeout}.'),
      ],
      'trade-off': [
        onDeck('pins', kite('d-tradeoff', 'Both deciding buys a shorter wait with watts: a trade-off, availability against power. Your runs measured both sides, and you recommended {choice}.')),
        kite('d-tradeoff-point', 'The spare’s readiness is a trade-off point: one decision that moves two qualities at once.'),
      ],
      views: [
        kite('d-views', 'No single view held the answer. Availability showed who wakes the spare; Deployment showed that it shared the primary’s rail.'),
        kite('d-views-2', 'Architecture and Availability are component-and-connector views: parts and their message paths. Deployment shows allocation: what runs where.'),
      ],
      measured: [kite('d-measured', 'Every number here was measured, and only for these drills. Passing them shows the ship survives them, not that it is safe.')],
    },
    // When the student recommended both deciding, the timeout is no longer the finished design's own number: these
    // lines are said in place of the debrief's line of the same key, and the ones in `omit` are not said.
    debriefActive: {
      instead: {
        'd-sensitivity': kite('d-sensitivity-active', 'For a warm spare, the timeout is a sensitivity point: the wait depends on it directly.'),
        'd-sensitivity-alone': kite('d-sensitivity-alone-active', 'For a warm spare, the timeout is a sensitivity point: the wait depends on it directly.'),
        'd-sensitivity-long-argued': kite('d-sensitivity-long-argued-active', 'With a warm spare, a longer timeout would leave the fans waiting longer when a part stops; you didn’t run that, so it’s argued.'),
      },
      omit: ['d-sensitivity-chosen', 'd-sensitivity-chosen-argued'],
    },
    // Before the first run of each step: which needle the student expects over the limit (section 10).
    predict: {
      ask: onDeck('criterion', kite('predict-ask', 'Before you run: which needle do you expect over the limit? Press it, or press None.',
        'A key for each of your scenarios, “None”, and “Skip”.')),
      right: kite('predict-right', 'As you expected.'),
      wrong: kite('predict-wrong', 'Not what you expected. Look at what that drill took down.'),
    },
    // Both designs are defensible. The selected reasons form the written record, so they have no student voice clips.
    recommendation: {
      readings: [
        line('reason-warm', 'Record', 'Warm spare · longest wait {passiveTicks} ticks · {passiveWatts} W'),
        line('reason-both', 'Record', 'Both deciding · longest wait {activeTicks} ticks · {activeWatts} W'),
        line('reason-limits', 'Record', 'The fans coast for {limit} ticks. The captain needs a wait of {needTicks} ticks or less. Mara has {powerLimit} W.'),
      ],
      example: line('reason-example', 'Record', 'A lamp lasts 5 hours on bright and 9 on dim. Our shift lasts 8 hours. We choose dim to cover the shift and accept less light.'),
      gain: {
        ask: line('reason-gain', 'Record', 'What does your choice gain for the crew?'),
        passive: line('reason-gain-warm', 'Record', 'We stay within Mara’s budget at {passiveWatts} W instead of {activeWatts} W.'),
        active: line('reason-gain-both', 'Record', 'We meet the captain’s need at {activeTicks} ticks instead of {passiveTicks}.'),
        hint: line('reason-gain-hint', 'Record', 'Compare your design’s wait with the captain’s need and its power with Mara’s budget. Which target does it meet?'),
      },
      cost: {
        ask: line('reason-cost', 'Record', 'What price can the crew accept for that gain?'),
        active: line('reason-cost-both', 'Record', 'We accept slower charging because Mara can take the watt above {powerLimit} W from the jump charger.'),
        passive: line('reason-cost-warm', 'Record', 'We accept {passiveTicks} ticks instead of {activeTicks} because the fans can coast for {limit} ticks.'),
        hint: line('reason-cost-hint', 'Record', 'The other design pays that price. Check which design draws power from the jump charger and which makes the fans coast longer.'),
      },
    },
    // The first two stops after Finish, away from the ship. The original spoken lines stay together with a written
    // reminder only after a miss. The full review is optional.
    // transfer-1's question is said in two lines: as one, its 30 words would pass the 25 a spoken line may have.
    transfer: {
      'transfer-1': {
        retry: line('transfer-1-retry', 'Record', 'During the jump, rail A powered the primary and the watchdog. Losing that rail stopped both. Which site powers the program that wakes the standby? Try again.'),
        ask: [
          kite('transfer-1', 'A shop’s database runs in data centre East, with a standby in West. The program that promotes the standby runs in East.'),
          kite('transfer-1-ask', 'East loses power. What do customers see?'),
        ],
        choices: [
          { correct: true, ask: line('transfer-1-a-ask', 'Student', 'The shop stays down.'),
            feedback: kite('transfer-1-a', 'Right. The standby has power, but whoever wakes it shared the fault, as your watchdog did.') },
          { ask: line('transfer-1-b-ask', 'Student', 'The standby takes over within seconds.'),
            feedback: kite('transfer-1-b', 'It has power, but the program that promotes it ran in East and went dark with it.') },
          { ask: line('transfer-1-c-ask', 'Student', 'Half of the orders are lost.'),
            feedback: kite('transfer-1-c', 'Nothing serves at all: the standby is never promoted, because its promoter ran in East.') },
        ],
      },
      'transfer-2': {
        retry: line('transfer-2-retry', 'Record', 'A stopped controller sends no more heartbeats. A late heartbeat still arrives. At 2 seconds both look silent. Which case fits the 3-second pause? Try again.'),
        ask: [kite('transfer-2', 'A load balancer drops a server after 2 seconds without an answer. Once an hour the server pauses for 3 seconds. What happens each hour?')],
        choices: [
          { correct: true, ask: line('transfer-2-a-ask', 'Student', 'The server is dropped although nothing failed.'),
            feedback: kite('transfer-2-a', 'Right. The timeout is shorter than a pause that is normal here, like a watchdog during a stall.') },
          { ask: line('transfer-2-b-ask', 'Student', 'Nothing: 3 seconds is too short to matter.'),
            feedback: kite('transfer-2-b', 'The balancer waits only 2 seconds, so a 3-second pause looks like a dead server to it.') },
          { ask: line('transfer-2-c-ask', 'Student', 'The server crashes.'),
            feedback: kite('transfer-2-c', 'The server is fine. The balancer mistakes its pause for a crash and drops it.') },
        ],
      },
    },
    ending: [
      line('d-captain', 'Captain', 'Next jump, I’ll sleep in my own cabin. Thank you, architect.'),
      kite('d-record-intro', 'I drafted the decision record from your runs. The last sentence is yours: what this design gives up, and why the crew can accept it.',
        'The record opens with the student’s reason already filled in. The student can edit it.'),
    ],
    // The decision record: read, not said. Lines that depend on the recommendation have one per choice.
    record: {
      issue: line('rec-issue', 'Record', 'Issue: in the jump, rail A’s loss stopped the primary, its warm spare and the watchdog, and the air stopped.'),
      decision: line('rec-decision', 'Record', 'Decision: the primary on the {primaryRail} computer; the warm spare and the watchdog on the {spareRail} computer; a heartbeat timeout of {timeout} ticks.'),
      decisionActive: line('rec-decision-active', 'Record', 'Decision: both controllers deciding, one on each rail computer; the watchdog on the {watchdogRail} computer.'),
      // The count keeps the joined faults one stimulus a scenario (section 13): it must not be dropped.
      criterion: line('rec-criterion', 'Record', 'Scenarios ({count}, one per condition and fault): {conditions}, when {failures}, the fans shall never go more than {limit} ticks without a command.'),
      // For a student who skipped Requirements: the scenarios Design ran are the crew's, and the record says so.
      criterionCrew: line('rec-criterion-crew', 'Record', 'The crew’s scenarios ({count}, one per condition and fault): {conditions}, when {failures}, the fans shall never go more than {limit} ticks without a command.'),
      assumption: line('rec-assumption', 'Record', 'Assumption: the reserve computer has power; no design keeps the fans going without it.'),
      singleFault: line('rec-single-fault', 'Record', 'Each drill cuts power to one computer or stops one program. Every program on a computer loses power with it. After a jump, messages can also arrive late.'),
      limits: line('rec-limits', 'Record', 'Technical constraints (Mara’s pins): at most 5 W on the rail computers, measured {watts} W; nothing more on the reserve computer.'),
      limitsActive: line('rec-limits-active', 'Record', 'Technical constraints (Mara’s pins): her pin on the rail computers moved from 5 W to 6 W for the air loop, measured {watts} W; nothing more on the reserve computer.'),
      evidence: line('rec-evidence', 'Record', 'Evidence: across {count} scenarios and the timings tested, the longest wait was {worst} ticks.'),
      // Only for the warm spare, when its longest wait is the limit itself.
      noMargin: line('rec-no-margin', 'Record', 'Risk: no margin. The longest wait, {worst} ticks, equals the limit.'),
      // The line about the other design: what it would have given, from the two measured designs (givenUp).
      chosen: line('rec-chosen', 'Record', 'Chosen: {choice}. Given up: {givenUp}.'),
      recommended: line('rec-recommended', 'Record', 'The captain asked for 4 ticks or less; we recommended {choice}.'),
      notCovered: line('rec-not-covered', 'Record', 'Not covered by a scenario: the air sensor, the fan drive, the reserve computer or a data cable failing.'),
      // A risk in the books' sense: a design decision that may lead to trouble for a stated requirement.
      sharedProgram: line('rec-risk-program', 'Record', 'Risk: both controllers run the same program, so one bug could stop both.'),
      decideAgain: line('rec-decide-again', 'Record', 'Decide again if: the rails’ power budget changes, or a stall lasts longer than 4 ticks.'),
      blank: { label: 'What we gave up', prompt: 'What this design gives up, and why the crew can accept it' },
    },
    // What the other design would have given, for the record's “Given up”, by the design chosen. The sixth watt comes
    // from the jump drive's charger, so the jumps' speed is named on the side of both deciding.
    givenUp: {
      passive: 'both deciding’s {activeTicks} ticks, {fewer} fewer than ours, at {activeWatts} W, {moreWatts} W more, with the watt over 5 W from the jump drive’s charger and slower jumps',
      active: 'the warm spare’s {passiveWatts} W, {moreWatts} W less than ours, and jumps at full speed, for a wait of {passiveTicks} ticks instead of {activeTicks}; our watt over 5 W comes from the jump drive’s charger',
    },
    // Shown beside the student's sentence once the record is saved, with three questions to check theirs against.
    // Nothing is graded.
    modelSentence: {
      passive: 'We kept the warm spare: {passiveTicks} ticks is within our limit of {limit}, and both deciding’s {activeTicks} ticks would have cost {activeWatts} W, over Mara’s 5 W, and slower jumps.',
      active: 'We gave up {moreWatts} W and some speed on every jump for a wait of {activeTicks} ticks instead of {passiveTicks}: it meets the captain’s four, and Mara moved her pin to {activeWatts} W.',
    },
    selfCheck: { title: 'Check your sentence against it', questions: ['Does yours name what was given up?', 'Does it use a result from each run?', 'Does it give a reason the crew can accept?'] },
  },
};


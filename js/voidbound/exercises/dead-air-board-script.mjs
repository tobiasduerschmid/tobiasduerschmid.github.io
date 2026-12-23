// Dead Air on one board, phases 2 and 3: every line the student reads or hears, as data (design section 25). Pure
// data with no imports, so the board's beats can use the lines without loading the Studio's engine. The logic that
// chooses among them is dead-air-board-phases.mjs; docs/stargazer-exercise-1-script.md is generated from both.

const line = (id, speaker, text, does) => ({ id, speaker, text, ...(does && { does }) });
const kite = (id, text, does) => line(id, 'Kite', text, does);
const ask = (id, kind, question, answer) => ({ id, kind, ask: line(`${id}-ask`, 'Student', question), answer });
/** A line that names an instrument of the deck: on a short window the deck shows that instrument's page with it. */
const onDeck = (deck, item) => ({ ...item, deck });
/** A hint in three strengths; `decks` names the instrument a strength's words name, if any. */
const hint = (id, nudge, where, show, decks = {}) => {
  const strength = (name, text) => (decks[name] ? onDeck(decks[name], kite(`${id}-${name}`, text)) : kite(`${id}-${name}`, text));
  return { nudge: strength('nudge', nudge), where: strength('where', where), show: strength('show', show) };
};

/**
 * Every line of phases 2 and 3 and the ending. `{placeholders}` are filled from the student's own runs. `does` is what
 * the student does or what the screen shows while the line is said. `deck` (onDeck) is the instrument a line names:
 * 'criterion' (the table of needles), 'air' (the air strip, its timeline of who was on duty) or 'pins' (Mara's pins);
 * on a short window the deck turns to that page as the line is shown (board-deck.mjs). Questions to the student are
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
      kite('p2-open', 'We know what broke last night. Before we change anything, let’s find out what a fix must achieve. The captain and Mara are waiting.',
        'The strip moves to Criteria. The student picks whom to talk to first; the talk opens on the bench under the diagram.'),
    ],
    talks: {
      captain: {
        opening: [
          line('cap-open-1', 'Captain', 'Our whole crew slept on reserve air last night. I sealed those cabins myself.'),
          line('cap-open-2', 'Captain', 'I’m no engineer. I can’t tell you how long the fans may stop. I can tell you what scares me.',
            'Three questions appear under his words, to ask in any order.'),
        ],
        questions: [
          ask('cap-q-never', 'need', 'What must never happen again?', [
            line('cap-a-never', 'Captain', 'The air stopping. Things break out here, one at a time. Whatever breaks next, the fans keep going.'),
          ]),
          ask('cap-q-know', 'evidence', 'How will you know a fix works?', [
            line('cap-a-know', 'Captain', 'Yesterday’s drill passed, and I trusted it. Then the jump proved it wrong. Show me a test that would have failed last night.'),
          ]),
          ask('cap-q-build', 'build', 'What would you like me to build?', [
            line('cap-a-build', 'Captain', 'That’s your call, not mine. If I start choosing wiring, we’re in real trouble. Build whatever keeps the air moving.'),
          ]),
        ],
        closing: [line('cap-close', 'Captain', 'Bring me what you come up with. I’ll read it before anyone touches the ship.')],
      },
      mara: {
        opening: [
          line('mara-open-1', 'Mara', 'A couple of things are mine to decide. I’m pinning them on your board.'),
          line('mara-pin-power', 'Mara', 'Life support’s rail computers get five watts between them. Every watt on the rails is budgeted, and that budget is mine.',
            'A pin with Mara’s name appears on the two rail computers: at most 5 W. The student answers “And the second?”'),
          line('mara-pin-reserve', 'Mara', 'And nothing more runs on the reserve computer. It’s rated for the sensor and the fans. If it browns out, the fans stop with it.',
            'A second pin appears on the reserve computer: the sensor and the fans only. Three questions appear under her words.'),
        ],
        questions: [
          ask('mara-q-build', 'build', 'What would you build?', [
            line('mara-a-build', 'Mara', 'Run both controllers all the time, both deciding every cycle. Then nothing has to wake up when a controller dies. It goes on your board.',
              'A note with Mara’s idea, “both deciding”, appears as a chip beside her limits.'),
          ]),
          ask('mara-q-never', 'need', 'What must not happen again?', [
            line('mara-a-never', 'Mara', 'A spare sitting ready while the air stops. I tested it yesterday and it worked. I never want to trust a test like that again.'),
          ]),
          ask('mara-q-know', 'evidence', 'How would you check a fix?', [
            line('mara-a-know', 'Mara', 'Same as yesterday, but rougher. Yesterday I broke the gentlest thing I could think of.'),
            line('mara-a-know-2', 'Mara', 'Break what the jump broke, and then whatever else can break.'),
          ]),
        ],
        closing: [line('mara-close', 'Mara', 'Go on. And if my idea’s any good, the run will say so.')],
        // When the student did not ask what she would build, she volunteers her idea: no question is a gate.
        // When the student adds the reserve computer's power to the drill: the one failure no design survives.
        reserve: [line('mara-reserve', 'Mara', 'If the reserve goes, the fans have no power, and no software survives that. That’s why it has its own battery.',
          'The criterion’s sentence adds: assumes the reserve computer has power.')],
        closingIdea: [line('mara-close-idea', 'Mara', 'One more thing. Run both controllers all the time, both deciding every cycle. I’ll stick that idea on your board.',
          'A note with Mara’s idea, “both deciding”, appears as a chip beside her limits.')],
      },
    },
    criterion: [
      onDeck('criterion', kite('crit-intro', '“Never again” can’t fail a run. So let’s build a criterion that can: a test any fix must pass.',
        'The criterion’s sentence and table appear on the bench under the diagram.')),
      kite('crit-failures', 'First, what fails in the drill. In the Deployment view, select each thing that could break, and add it.',
        'The student selects parts in the Deployment view, or in the list beside it, and adds each as “this fails”. Each becomes a column of the table.'),
      kite('crit-conditions', 'Second, the conditions: like yesterday’s drill, yours runs on a calm ship.', 'The table’s one row reads “A calm ship”.'),
      onDeck('air', kite('crit-measure', 'Third, what we measure: the longest time the fans go without a command. Open last night’s run and bracket that gap on the strip.',
        'Last night’s run is on the air strip. The student drags a bracket from one command to the next point that matters to them.')),
      onDeck('air', kite('crit-limit', 'Last, the limit in ticks: how long may the fans go without a command? Mark it on last night’s strip.',
        'The student marks a tick on the strip; the sentence shows the limit in ticks.')),
      onDeck('criterion', kite('crit-try', 'Now try your criterion on last night’s ship. If last night passes it, it can’t tell last night from a good night.',
        'The student presses “Try it on last night’s ship”. Each cell of the table fills with its needle.')),
    ],
    // When the student points at something the drill cannot break by itself.
    notBreakable: kite('crit-not-breakable', 'This drill can’t break {part} on its own. It can cut a computer’s power, or stop a controller’s or the watchdog’s program.'),
    selfCheck: {
      catches: [
        onDeck('criterion', kite('sc-catches-1', 'Last night’s ship fails your criterion. With rail A down, the fans went {ticks} ticks without a command, and your limit is {limit}.')),
        onDeck('criterion', kite('sc-catches-2', 'So this criterion would have caught last night. Now show it to the captain.', 'The student presses “Show the captain”.')),
      ],
      'misses-yesterday': [
        kite('sc-misses-yesterday', 'You chose yesterday’s drill, and last night’s ship passes it again: the spare took over after {ticks} ticks.'),
        kite('sc-misses-yesterday-2', 'Yesterday’s drill passed too, before the jump. What failed during the jump?'),
      ],
      'misses-other': [
        onDeck('criterion', kite('sc-misses-other', 'Last night’s ship passes your criterion: its longest wait was {ticks} ticks. None of your failures is the one from the jump.')),
      ],
      'limit-lets-it-pass': [
        kite('sc-limit-passes', 'Last night’s ship passes. With rail A down the fans went {ticks} ticks without a command, and your limit allows {limit}.'),
        onDeck('air', kite('sc-limit-passes-2', 'Look on the strip at when the air stopped, counted from the last command.')),
      ],
      'too-long': [
        onDeck('air', kite('sc-too-long', 'Last night fails your criterion, so it would catch that night. But on the strip, the air stopped {coast} ticks after the last command.')),
        kite('sc-too-long-2', 'Your limit allows {limit}. A fix could pass it with the air already still.'),
      ],
      'too-strict': [
        onDeck('air', kite('sc-too-strict', 'Last night fails, good. But your limit asks for {limit} ticks, and on the strip the air kept moving longer than that.')),
        kite('sc-too-strict-2', 'A limit tighter than the air needs is a wish, not a need. Where did the air stop?'),
      ],
      'no-failures': [kite('sc-no-failures', 'Pick at least one failure first, so the drill has something to break.')],
      'no-limit': [onDeck('air', kite('sc-no-limit', 'Mark the limit on last night’s strip first, so the run has a number to fail.'))],
    },
    captainsReading: {
      covers: [
        line('cr-covers', 'Captain', 'Either rail, or a program, and the air keeps moving through each. That’s what I asked for, in a form you can test.'),
        kite('cr-after', 'He signed it off. Now we change the ship until it passes.', 'The student presses “On to the design”.'),
      ],
      missing: {
        'rail-a': line('cr-missing-rail-a', 'Captain', 'Last night it was rail A. I don’t see rail A in here.'),
        'rail-b': line('cr-missing-rail-b', 'Captain', 'This covers rail A. And if the other rail goes?'),
        'program-stop': line('cr-missing-program', 'Captain', 'And yesterday’s failure, the program stopping? That counts too.'),
      },
      fix: kite('cr-fix', 'Add what he asked for, then try it on last night’s ship again.'),
    },
  },

  phase3: {
    steps: {
      'either-rail': {
        opening: [
          onDeck('criterion', kite('s1-open', 'Your criterion is the table under the diagram: one needle per drill. Run my criterion tries them all.',
            'The strip moves to Design. The criterion’s table, with its needles, and Mara’s limits stay on the bench.')),
          kite('s1-reveal', 'You can now move parts in the Deployment view: drag one onto another computer, or use Move a part, under my words.',
            'Kite rings the Deployment view. The primary and the watchdog can now be dragged; Move a part moves those two and the warm spare. The sensor, the cabin air and the fans stay.'),
        ],
        feedback: {
          'one-rail': [kite('f1-one-rail', 'Both controllers and the watchdog still share one computer, so one rail takes them all: {ticks} ticks without a command.')],
          'spare-only': [
            kite('f1-spare-only-1', 'The spare is off the primary’s rail now, so you expected it to take over. With {rail} down: {ticks} ticks.'),
            kite('f1-spare-only-2', 'It had power and never took over. In the Availability view: what must happen before a spare takes over?'),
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
            kite('f1-passes-watchdog-lesson', 'This time the watchdog runs beside the spare. A spare helps only if whoever wakes it survives the same failure.'),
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
          line('s2-malik-1', 'Malik', 'Captain wants us moving. We jump again within the hour, so the next failure could come right after a jump.',
            'Malik’s remark appears under Kite’s words, with his portrait. The student presses “Show me the log”.'),
          line('s2-malik-2', 'Malik', 'Last night’s log: right after the jump, the link between the rail computers stalled. Messages across it arrived a few ticks late.',
            'The log opens under Malik’s remark: the link between the two rail computers, stalled for four ticks just after the jump. Nothing else failed.'),
          kite('s2-kite-condition', 'That’s a condition: nothing broke, messages ran late. Add “just after a jump” to your conditions.',
            'Under Malik’s remark, “Add “just after a jump”” adds a second row to the table.'),
        ],
        conditionAdded: [
          kite('s2-reveal-timeout', 'The watchdog’s timeout is now a dial under my words: the silent ticks it waits before waking the spare.',
            'The timeout dial appears under Kite’s words. The student can set it from 2 to 8 ticks.'),
          onDeck('criterion', kite('s2-run-again', 'Run your criterion with the new condition before you change anything.')),
        ],
        feedback: {
          'condition-first': [kite('f2-condition-first', 'Add “just after a jump” to your conditions first, so the run includes Malik’s stall.')],
          'jump-untouched': [kite('f2-untouched', 'You changed nothing. Just after a jump, with {rail} down, the fans went {ticks} ticks without a command.')],
          'jump-untouched-reveal': [
            onDeck('air', kite('s2-reveal-timeline', 'The run now draws a timeline of who was on duty. Who was on duty when {rail} failed?',
              'Kite rings the timeline under the run. It shows a takeover mark during the stall, before the rail fails.')),
          ],
          'too-short': [
            kite('f2-too-short-1', 'You shortened the timeout so the spare wakes sooner. Just after a jump, it woke the spare although nothing had failed.'),
            onDeck('air', kite('f2-too-short-2', 'Then {rail} failed, taking the controller on duty and its watchdog together: {ticks} ticks without a command.')),
          ],
          'too-long': [
            kite('f2-too-long-1', 'A longer timeout rides out the late heartbeats: no false alarm this time.'),
            kite('f2-too-long-2', 'But a real failure waits just as long. On a calm ship, with {rail} down, the fans went {ticks} ticks.'),
          ],
          passes: [onDeck('criterion', kite('f2-passes-1', 'Every needle passes, on a calm ship and just after a jump. The longest wait was {worst} ticks.'))],
          'passes-one-side': [kite('f2-passes-try', 'Curious what a longer timeout does? Try one; you can always set this back.')],
          'passes-both-sides': [kite('f2-passes-between', 'Shorter, a stall looks like a failure; longer, the air waits. A timeout of {timeout} sits between the two.')],
        },
        next: { act: 'Go on' },
      },
      'how-ready': {
        opening: [
          kite('s3-reveal', 'The spare’s readiness is now a switch: warm spare, or both controllers deciding. Mara’s idea sits beside it.',
            'Kite rings the readiness switch, with Mara’s note beside it.'),
          onDeck('criterion', kite('s3-ask', 'Mara asked you to try her idea. Flip the switch and run your criterion, or keep the warm spare.',
            'Two choices: flip the switch, or “Keep the warm spare”.')),
        ],
        feedback: {
          'active-over-power': [
            kite('f3-active-1', 'Both deciding means nothing waits to be woken, and the wait shows it: {worst} ticks at most.'),
            onDeck('pins', kite('f3-active-2', 'But the power pin reads {watts} watts.', 'Mara’s power pin turns to “over”.')),
          ],
          'mara-reacts': [line('mara-own-idea', 'Mara', '{watts} watts. Both computers busy every cycle. My own idea breaks my own limit.')],
          'passes-untried': [kite('f3-passive-untried', 'Still a warm spare: {worst} ticks, {watts} watts. Try Mara’s idea, or keep the warm spare.')],
          passes: [
            onDeck('pins', kite('f3-passive-back', 'Back to the warm spare: {worst} ticks at most, {watts} watts. Your design meets the captain’s criterion and both of Mara’s pins.')),
            kite('f3-done', 'That’s the job: a design that passes every drill you set and every limit the crew pinned.',
              'Two buttons: “Hear the captain’s wish” and “Finish”.'),
          ],
          kept: [
            kite('f3-kept', 'You kept the warm spare without trying Mara’s idea. Your call; what both deciding costs stays argued, not measured.'),
          ],
        },
      },
    },
    outside: {
      'on-reserve': {
        say: line('out-reserve', 'Mara', 'Not on the reserve computer, please. It’s rated for the sensor and the fans, and {part} is neither.'),
        fix: onDeck('criterion', kite('out-reserve-fix', 'Move {part} back onto a rail computer, then run your criterion.')),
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
        fix: onDeck('criterion', kite('out-extra-fix', 'Remove {part}, then run your criterion.')),
      },
    },
    hints: {
      'either-rail': {
        'one-rail': hint('h1-one-rail', 'Last night one rail took both controllers. What would keep one of them alive?',
          'In the Deployment view, look at which computer each controller runs on.',
          'Move the warm spare onto the rail B computer, then run your criterion.', { show: 'criterion' }),
        'spare-only': hint('h1-spare-only', 'The spare was ready but never took over. Who decides that it should?',
          'In the Availability view, follow the heartbeat line to the watchdog. Then find its computer in Deployment.',
          'Move the watchdog onto the spare’s rail computer, then run your criterion.', { show: 'criterion' }),
        'watchdog-only': hint('h1-watchdog-only', 'The watchdog noticed. What did it have left to wake?',
          'In the Deployment view, find the warm spare’s computer.',
          'Move the warm spare onto the watchdog’s rail computer, then run your criterion.', { show: 'criterion' }),
        other: hint('h1-other', 'One drill still fails. What runs on the rail that drill takes down?',
          'In the Deployment view, look at the computer of the rail whose needle is over the limit.',
          'Put the primary on one rail, and the spare and the watchdog together on the other.', { where: 'criterion' }),
      },
      'after-jump': {
        'condition-missing': hint('h2-condition', 'Malik’s news changes the conditions your drills run in.',
          'The conditions are the rows of your criterion’s table.',
          'Add “just after a jump” to your criterion’s conditions.', { where: 'criterion', show: 'criterion' }),
        'jump-untouched': hint('h2-untouched', 'During the stall, nothing had failed. Why would the watchdog wake the spare?',
          'Compare the timeout on the dial with how late Malik’s log says the messages were.',
          'Raise the timeout one tick at a time, and run after each, until no false alarm comes.'),
        'too-short': hint('h2-too-short', 'The watchdog woke the spare when nothing had failed. What did it take for a failure?',
          'The heartbeats were late, not gone. Compare the timeout with how late they were in Malik’s log.',
          'Raise the timeout one tick at a time, and run after each, until no false alarm comes.'),
        'too-long': hint('h2-too-long', 'Now the watchdog waits patiently, for real failures too.',
          'The timeout counts the silent ticks before the spare wakes, and the fans coast only so long.',
          'Lower the timeout one tick at a time, and run after each, until the calm drills pass again.'),
      },
      'how-ready': {
        untried: hint('h3-untried', 'Mara has an idea she wants tried.', 'Her idea sits beside the readiness switch.',
          'Flip the switch to both deciding and run your criterion.', { show: 'criterion' }),
        'active-over-power': hint('h3-over-power', 'The waits are fine. Which of the crew’s limits is not?', 'Look at Mara’s power pin.',
          'Flip the switch back to the warm spare and run your criterion.', { where: 'pins', show: 'criterion' }),
      },
      common: {
        // Before the first run of phase 3, whether or not a part was moved yet.
        'no-run': hint('h-no-run', 'Nothing has run here yet. Which of your drills do you expect the design to fail as it stands?',
          'Run my criterion sits under my words. One run tries every drill of your criterion on the design as it stands.',
          'Press Run my criterion, then read each needle against your limit: one over it names the drill to fix first.', { where: 'criterion', show: 'criterion' }),
        'not-run': hint('h-not-run', 'You changed the design since the last run. What does it do now?', 'Run my criterion sits under my words.',
          'Press Run my criterion and read the longest wait.', { where: 'criterion', show: 'criterion' }),
        // Its “show me” is the fix line of what is outside (script.phase3.outside).
        outside: { nudge: kite('h-outside-nudge', 'Part of the design is outside what the crew allows.'), where: kite('h-outside-where', 'Read what was said after your last run.') },
      },
    },
    stretch: {
      opening: [
        line('st-captain', 'Captain', '{limit} ticks sounds close to me. I’d sleep better at four ticks or less. Can you get me there?'),
        onDeck('criterion', kite('st-kite', 'A second gauge now holds his four ticks. Try designs against it, then bring both numbers to him and Mara.',
          'A second row of needles appears at 4 ticks. Runs on it do not change the finished design.')),
      ],
      feedback: {
        'stretch-warm': [kite('st-warm', 'This warm spare waits up to {worst} ticks, over the captain’s four. Before it serves, the watchdog must notice and the spare must start.')],
        'stretch-breaks-criterion': [onDeck('criterion', kite('st-warm-fails', 'On a calm ship that waits {calmWorst} ticks, still over four, and just after a jump it breaks your criterion: {ticks} ticks.'))],
        'stretch-active': [kite('st-active', 'Both deciding meets his four ticks: {worst} at most. It also draws {watts} watts against Mara’s {limit}.')],
        // Both deciding that passes but waits over four ticks: always a drill just after a jump in this design space.
        'stretch-active-over-wish': [onDeck('air', kite('st-active-over-wish', 'Both deciding still waits up to {worst} ticks just after a jump, over his four. The timeline shows who was on duty.'))],
      },
      bring: kite('st-bring', 'You have both numbers. Which design do you recommend to them, and why?',
        'Two choices: recommend the warm spare, or both deciding.'),
      answers: {
        passive: [
          line('rec-warm-captain', 'Captain', '{passiveTicks} ticks, and Mara keeps her watts. I asked for four, but not at the price of her budget. Agreed.'),
          line('rec-warm-mara', 'Mara', 'Thank you. {passiveWatts} watts, and the spare sleeps until it’s needed.'),
        ],
        active: [
          line('rec-active-captain', 'Captain', '{activeTicks} ticks. That’s what I wanted. Mara, can you find the watts?'),
          line('rec-active-mara', 'Mara', 'Not without taking them from the rails’ other work. I pinned five for a reason. No.'),
          line('rec-active-captain-2', 'Captain', 'Then the warm spare. {passiveTicks} ticks it is.'),
        ],
      },
    },
    debrief: {
      'single-point-of-failure': [kite('d-spof', 'Last night one fault, rail A, reached both controllers and the watchdog: a single point of failure. Only the Deployment view showed it.')],
      independence: [kite('d-independence', 'You put the controllers on different rails. Redundancy needs independence: a spare helps only against failures it doesn’t share.')],
      'independence-watchdog': [kite('d-independence-watchdog', 'That includes whoever wakes it. With the watchdog on the primary’s rail, your run waited {ticks} ticks and nothing took over.')],
      'passive-active': [
        kite('d-passive-active', 'Your warm spare is passive redundancy: it waits to be woken. Both deciding is active redundancy: nothing has to wake.'),
        kite('d-passive-active-numbers', 'Measured on your ship: {passiveTicks} ticks at {passiveWatts} watts, against {activeTicks} ticks at {activeWatts} watts.'),
      ],
      'passive-argued': [kite('d-passive-argued', 'Your warm spare is passive redundancy: it waits to be woken. Active redundancy has both deciding; its cost to Mara’s watts is argued, not measured.')],
      'sensitivity-short': [
        kite('d-sensitivity', 'The timeout is a sensitivity point: the wait depends on it directly.'),
        kite('d-sensitivity-short', 'At {shortTimeout}, late heartbeats looked like a failure; then {rail} failing cost {ticks} ticks.'),
      ],
      'sensitivity-short-argued': [
        kite('d-sensitivity-alone', 'The timeout is a sensitivity point: the wait depends on it directly.'),
        kite('d-sensitivity-short-argued', 'Shorter would let a stall look like a failure; you didn’t run that, so it’s argued.'),
      ],
      'sensitivity-long': [
        kite('d-sensitivity-long', 'At {longTimeout}, a real failure waited {ticks} ticks.'),
        kite('d-sensitivity-chosen', 'Yours, {timeout}, sits between.'),
      ],
      'sensitivity-long-argued': [
        kite('d-sensitivity-long-argued', 'Longer would make real failures wait longer; you didn’t run that, so it’s argued.'),
        kite('d-sensitivity-chosen-argued', 'Yours is {timeout}.'),
      ],
      'trade-off': [onDeck('pins', kite('d-tradeoff', 'Both deciding buys a shorter wait with watts: a trade-off. The runs measured both sides; Mara’s pin decided it.'))],
      'trade-off-argued': [kite('d-tradeoff-argued', 'A shorter wait would cost watts: a trade-off you argued, not measured.')],
      scenario: [
        onDeck('criterion', kite('d-scenario-1', 'Your criterion is a quality attribute scenario. The failures are its stimulus; the conditions, its environment.')),
        kite('d-scenario-2', 'The rails’ hardware and the controller’s software are its sources, the controllers its artifact, the fans kept commanded its response.'),
      ],
      'scenario-measure': [kite('d-scenario-3', 'And {limit} ticks without a command is its response measure: the part a run can fail.')],
      views: [kite('d-views', 'You needed three views to find the problem. The fix, where things run, shows in only one of them: Deployment.')],
      measured: [kite('d-measured', 'Every number here was measured, and only for these drills. Passing them shows the ship survives them, not that it is safe.')],
    },
    ending: [
      line('d-captain', 'Captain', 'Next jump, I’ll sleep in my own cabin. Thank you, architect.'),
      kite('d-record-intro', 'I drafted the decision record from your runs. The last sentence is yours: what this design gives up, and why the crew can accept it.',
        'The decision record opens with its draft and one empty field.'),
    ],
    record: {
      decision: line('rec-decision', 'Record', 'Decision: the primary on the {primaryRail} computer; the warm spare and the watchdog on the {spareRail} computer; a heartbeat timeout of {timeout} ticks.'),
      criterion: line('rec-criterion', 'Record', 'Criterion: {conditions}, when {failures}, the fans go at most {limit} ticks without a command.'),
      assumption: line('rec-assumption', 'Record', 'Assumption: the reserve computer has power; no design keeps the fans going without it.'),
      limits: line('rec-limits', 'Record', 'Mara’s limits: at most 5 W on the rail computers, measured {watts} W; nothing more on the reserve computer.'),
      evidence: line('rec-evidence', 'Record', 'Evidence: over {count} drills, the longest wait was {worst} ticks.'),
      considered: line('rec-considered', 'Record', 'Considered: both controllers deciding, {activeTicks} ticks at {activeWatts} W, over Mara’s limit.'),
      recommended: line('rec-recommended', 'Record', 'The captain asked for 4 ticks or less; we recommended {choice}.'),
      blank: { label: 'What we gave up', prompt: 'What this design gives up, and why the crew can accept it' },
    },
  },
};


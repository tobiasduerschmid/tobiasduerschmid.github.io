const missions = [
  {
    evidence: {
      engineer: 'What stopped working during the jump, and what still had power?',
      captain: 'What must keep working for the crew during a power cut?',
    },
    style: 'The monitor acts as a client. It asks an oxygen service, the server, for a reading. Draw each possible request path. When a rail goes dark, which servers can still hear that client?',
    tactic: 'The goal is availability. Redundancy provides a spare. Fault isolation limits what a single failure can take down. Test a program crash and a power cut separately. Do those two tests tell you the same thing?',
    predict: 'Imagine losing one power rail while the other stays live. Which controllers could still answer me? Try the same thought experiment with the other rail.',
    alternative: 'Think back to yesterday’s drill. Which failure would your alternative survive, and which one might still leave us without a reading?',
    risk: 'We’ve checked each power cut. What else do both controllers depend on that could still leave the crew without an oxygen reading?',
    patch: 'Kite got a reply at startup. Which power cut would tell us whether that reply gave us enough reason to trust the repair?',
    proof: 'Which outage result shows that the monitor can still reach a controller?',
  },
  {
    evidence: {
      captain: 'When does the antenna turn away from the buoy, and how long does decoding take?',
      engineer: 'How much time do the air check and the archive each need, and when are they due?',
    },
    style: 'The coordinator can wait for the archive’s reply or hand work off through a queue. Trace the point where the coordinator is free to send the air check. Which kind of communication lets you change that timing?',
    tactic: 'The goal is timely delivery. Scheduling can change the order of ready jobs. Decoupling the coordinator from the archive changes when jobs become ready. Which problem do you see in the finish times?',
    predict: 'Imagine all three jobs arriving together. If the coordinator waits for the archive to reply, when can it release the other requests?',
    alternative: 'Pick one job and compare its finish time with its deadline. How would a different way of scheduling the archive change that result?',
    risk: 'Our test covers one burst of work. If fresh requests kept arriving, which job might have trouble getting a turn on the processor?',
    patch: 'Kite moved the archive forward. Which job might now finish too late even if the archive looks faster than before?',
    proof: 'Which finish time shows that the crew’s most urgent deadline is safe?',
  },
  {
    evidence: {
      pilot: 'Which orders did the pilot mean to send, and what did each one say?',
      engineer: 'In what order did the hangar actually receive the messages?',
    },
    style: 'Follow one order through a pipeline. The bridge issues it, the radio delivers it, and the hangar acts. If you add a filter, what will the data look like at its input? Will every copy pass through it?',
    tactic: 'The goal is to survive repeat deliveries without repeating a launch. An idempotent receiver needs a way to recognize an old request. How would you distinguish two real orders that happen to have the same wording?',
    predict: 'I’d trace each radio delivery separately. What does the filter know at that instant, and how many pods do you expect to have left the bay?',
    alternative: 'Compare your design with another way to recognize repeats. Which delivery would make the two designs behave differently, and what would Malik see?',
    risk: 'Suppose the hangar computer restarts between two deliveries. What would it need to recover before you could trust it with another launch order?',
    patch: 'Kite wants to save memory. Under what sequence of deliveries would you notice that the filter had forgotten something it still needed?',
    proof: 'What do the launch counts tell Malik about the effect of each delivery?',
  },
  {
    evidence: {
      engineer: 'How much processor time does each air check need before the pods dock?',
      captain: 'What must reach the pods before the link closes, and what could the crew live without?',
    },
    style: 'Think of our processor as one worker serving a shared queue. Several jobs can wait together, but only one runs at a time. Which finish times could change if you rearranged the queue? What would happen to the total time?',
    tactic: 'The goal is to protect the essential services under overload. Priority affects when a job finishes. Graceful degradation can reduce the work it needs. Which measurement would tell you that priority alone can’t solve a timing problem?',
    predict: 'I’d mark each deadline on the processor timeline. Even if everything fits before contact ends, which earlier deadline might still be at risk?',
    alternative: 'Imagine proposing a different docking plan to Minho. What would you send to the pods or copy from the buoy? How much time would that leave?',
    risk: 'You’ve protected the essentials. What did the crew give up for that margin, and who might feel the loss most after docking?',
    patch: 'Kite wants the pilots to get guidance sooner. Which job might now finish too late for docking, and how would you check?',
    proof: 'Which two finish times show that the cabins and the docking collar will have air when the pods arrive?',
  },
];

export function applyToMission(index, topic) {
  const mission = missions[index];
  return topic === 'styles' ? mission.style : mission.tactic;
}

function interviewPrompt(interview, mission) {
  const missing = interview.scenario.goals.find(goal => !interview.covered(goal));
  if (!missing) return mission.predict;
  const heard = missing.requires.flat().some(id => interview.heard.has(id));
  const next = heard
    ? 'You’ve heard a useful reply from ' + missing.label + '. Go back and pin the relevant quote.'
    : 'I’d ask ' + missing.label + ' for the missing clue and pin the reply.';
  return next + ' ' + mission.evidence[missing.id];
}

function failedRun(index, plan) {
  if (index === 0) {
    if (plan.replication === 'single') return 'Follow the monitor’s request after the only controller loses power. What would have to be available for a reading to get through?';
    return 'Compare the two power cuts in the results. Which parts of the system disappear together, and how does that affect the monitor’s path to a controller?';
  }
  if (index === 1) {
    if (plan.communication === 'blocking') return 'Look at the time spent waiting for the archive. When the coordinator can finally send another request, which deadlines have already passed?';
    return 'The queue lets the coordinator send more requests. Which job actually gets the processor first, and how long does that leave for each waiting job?';
  }
  if (index === 2) {
    if (plan.location === 'sender') return 'Trace the message from the bridge through the radio. At what point does the extra delivery appear, and does your filter see it?';
    if (plan.key === 'payload') return 'I’d compare the first two orders. When their words match, what can the filter tell about how many launches Malik intended?';
    return 'Pause just before the final delivery. Which earlier requests can the filter still recognize, and what did it forget along the way?';
  }
  if (plan.voice === 'full' && plan.charts === 'full') {
    return 'I’d add up the time for every job before rearranging them. How does that total compare with the time left on the link?';
  }
  return 'Compare the two air checks on your timeline. What ran between them, and how much time did that leave before the docking collar needed air?';
}

function designPrompt({ workspace, guided, index }, mission) {
  // A full editor session can diverge from quick setup. The recorded trial belongs to an earlier decision.
  const trial = workspace ? workspace.currentTrial() : guided?.tested && guided.trial;
  if (!trial) return mission.predict;
  if (trial.passed) return 'Your design passed the crew’s tests. ' + mission.alternative;
  if (!Object.keys(trial.plan).length) {
    return 'I couldn’t check this model against the crew’s requirements. Which part of the design does the first message in Results ask you to inspect?';
  }
  return failedRun(index, trial.plan);
}

function decisionPrompt({ index, guided, workspace, rationale }, mission) {
  const workedExample = index === 0 && guided && !workspace;
  const { choice, alternatives, consequences } = rationale;
  const hasAlternative = alternatives === undefined ? workedExample : alternatives.trim();
  if (choice?.trim() === '' || !hasAlternative) return mission.alternative;
  if (!consequences?.trim()) return mission.risk;
  return 'Before you send your decision to Kite, check it against the crew’s request. ' + mission.proof;
}

const reviewProgress = {
  pending: 'I’d compare the shortcut with your tested design.',
  passed: 'One check passed. There’s still a risk to investigate.',
  failed: 'You caught the shortcut. Keep that same check for the repair.',
  verified: 'Kite has retested the repair. Compare the results before and after.',
};

/** Suggest one question from the live mission, including after a return to an earlier step. */
export function coach(stage) {
  if (!stage) return 'All 24 of us are back together. Looking through the ship log, which decision would you revisit if the buoy passed behind the planet two ticks sooner?';
  const mission = missions[stage.index];
  if (stage.step === 1) return interviewPrompt(stage.interview, mission);
  if (stage.step === 2) return designPrompt(stage, mission);
  if (stage.step === 3) return decisionPrompt(stage, mission);
  const question = stage.patchStatus === 'verified' ? mission.proof : mission.patch;
  return (reviewProgress[stage.patchStatus] ?? reviewProgress.pending) + ' ' + question;
}

'use strict';

/**
 * A small design for the exercise rules' tests: a portal that hands work to one grader and records the grade. Small
 * enough to check by hand, and it has what the rules distinguish: types with behavior, two hosts, a line between
 * components, two workloads, and two scenarios (one met, one missed).
 */
const designText = `System "Grading" {
  Component portal : Portal {
    WaitingCapacity 32;
  }
  Component grader : Grader {
    WaitingCapacity 8;
  }
  Component gradebook : Gradebook {
    WaitingCapacity 32;
  }
  Connector run-tests {
    Role source;
    Role destination;
    Mode queue;
    Delay 0 ms;
    Attachment portal.grade To run-tests.source;
    Attachment grader.job To run-tests.destination;
  }
  Connector save-grade {
    Role source;
    Role destination;
    Mode queue;
    Delay 0 ms;
    Attachment grader.result To save-grade.source;
    Attachment gradebook.record To save-grade.destination;
  }
  Review {
    Scenario fast {
      Source "A student";
      Stimulus "opens the status page";
      Environment "on an ordinary day";
      Artifact "the portal";
      Response "the page is shown";
      Measure "every page within 300 ms";
      Workload status-checks;
      Title "Status page";
      Metric on-time;
      Threshold 100;
      DeadlineMs 300;
    }
    Scenario slow {
      Source "A student";
      Stimulus "submits a homework";
      Environment "on an ordinary day";
      Artifact "the grader";
      Response "the grade is recorded";
      Measure "every grade within 100 ms";
      Workload submissions;
      Title "Grading";
      Metric on-time;
      Threshold 100;
      DeadlineMs 100;
    }
  }
  Library {
    ComponentType Portal {
      Port submit Input Submission;
      Port status Input StatusQuery;
      Port grade Output Submission;
      Port received Output Receipt;
      Port page Output StatusPage;
      On submit {
        Outcome {
          Probability 1;
          Duration 20 ms;
          Emit grade;
          Emit received;
        }
      }
      On status {
        Outcome {
          Probability 1;
          Duration 10 ms;
          Emit page;
        }
      }
    }
    ComponentType Grader {
      Port job Input Submission;
      Port result Output Grade;
      On job {
        Outcome {
          Probability 1;
          Duration 2000 ms;
          Emit result;
        }
      }
    }
    ComponentType Gradebook {
      Port record Input Grade;
      Port recorded Output Grade;
      On record {
        Outcome {
          Probability 1;
          Duration 30 ms;
          Emit recorded;
        }
      }
    }
  }
  Deployment {
    Host WebVM {
      Lanes 1;
      MeanFailure never;
      MeanRepair never;
      IdlePower 20 W;
      ActivePower 60 W;
      DownPower 0 W;
    }
    Host GradeBox {
      Lanes 4;
      MeanFailure never;
      MeanRepair never;
      IdlePower 80 W;
      ActivePower 300 W;
      DownPower 0 W;
    }
    Allocate portal To WebVM;
    Allocate grader To GradeBox;
    Allocate gradebook To GradeBox;
  }
  Workloads {
    Workload submissions {
      Target portal.submit;
      Completion gradebook.recorded;
      Schedule periodic;
      Start 0 ms;
      Interval 5000 ms;
      Until 20000 ms;
      Deadline 60000 ms;
      Observe receipt At portal.received {
        Deadline 2000 ms;
      }
    }
    Workload status-checks {
      Target portal.status;
      Completion portal.page;
      Schedule periodic;
      Start 100 ms;
      Interval 1000 ms;
      Until 20000 ms;
      Deadline 300 ms;
    }
    Experiment {
      Horizon 90000 ms;
      Replications 1;
      Seed 17;
    }
  }
}
`;

/**
 * A further workload set, as an exercise file's `workloads` entry writes one: submissions arrive faster than one grader
 * serves them (one every 431 ms against 2 s of grading), so the grader's eight waiting places overflow.
 */
const busyWorkloads = `Workloads {
  Workload submissions {
    Target portal.submit;
    Completion gradebook.recorded;
    Schedule periodic;
    Start 0 ms;
    Interval 431 ms;
    Until 20000 ms;
    Deadline 60000 ms;
    Observe receipt At portal.received {
      Deadline 2000 ms;
    }
  }
  Experiment {
    Horizon 90000 ms;
    Replications 1;
    Seed 17;
  }
}
`;

/**
 * A small exercise file around the fixture design, as its YAML parses: a step with a prediction, and a step with a
 * written answer, a modeled test, a further test with a conditional hint, a knowledge check and a solution. `change`
 * may edit the copy in place.
 */
function exerciseFile(change = () => {}) {
  const raw = {
    version: 1,
    id: 'grading-night',
    title: 'Grading Night',
    description: 'Find out why grades arrive late.',
    estimated_minutes: 30,
    learning_objectives: ['Analyze a run to find where requests wait.'],
    start: { design: designText },
    given: [{ path: 'hosts', name: 'the devices' }],
    workloads: { busy: busyWorkloads },
    steps: [
      {
        key: 'brief', title: 'The Brief', estimated_minutes: 5, instructions: 'Read what the course needs.',
        predict: {
          question: 'What limits the status page?',
          options: [
            { text: 'The portal', resolved: 'The portal was idle for most of the run.' },
            { text: 'The grader', resolved: 'The grader was busy for the whole run.' },
          ],
        },
      },
      {
        key: 'repair', title: 'The Repair', instructions: 'Repair the design.',
        written: { prompt: 'What is wrong?', expert: 'One grader serves every submission.', self_check: ['Names where work waits'] },
        tests: [
          { scenario: 'fast' },
          {
            id: 'busy-graded', description: 'A busy hour: every submission is graded', workloads: 'busy',
            measure: { metric: 'on-time', workload: 'submissions', threshold: 97.5 },
            hints: [
              { title: 'Where a submission waits', text: 'Open the grader in Results.', when: { value: 'run.workloads.submissions.lost', at_least: 1 } },
              { text: 'Compare what arrives with what one grader finishes.' },
            ],
          },
        ],
        quiz: { title: 'Step 2 — Knowledge Check', questions: [{ question: 'Where did work wait?', options: ['At the grader', 'At the portal'], correct_indices: [0] }] },
        solution: { explanation: 'Add graders on the grading box.', design: designText },
      },
    ],
  };
  change(raw);
  return raw;
}

const engine = import('../../../js/architecture-studio/analysis.mjs');
const exerciseEngine = import('../../../js/architecture-studio/exercise-engine.mjs');

/** The fixture exercise, checked, with the engine adapter the exercise rules use in the browser. */
async function gradingExercise(change) {
  const { exerciseEngine: studio } = await exerciseEngine;
  const { checkExercise } = await import('../../../js/architecture-studio/exercise-spec.mjs');
  return { studio, exercise: checkExercise(exerciseFile(change), studio) };
}

/** The fixture as a design, with the engine that parsed it. */
async function gradingDesign() {
  const analysis = await engine;
  return { analysis, design: analysis.parseDesignDsl(designText) };
}

/** A deep copy of `design` that `change` may edit in place. */
function changed(design, change) {
  const copy = structuredClone(design);
  change(copy);
  return copy;
}

/**
 * Runs designs in the engine itself, as the page's worker does: one `{ result }` or `{ error }` per design, in order.
 * `ran`, when given, collects each outcome.
 */
async function engineRuns(ran = []) {
  const { analyzeArchitecture } = await engine;
  return async designs => designs.map(design => {
    let outcome;
    try {
      outcome = { result: analyzeArchitecture(design) };
    } catch (error) {
      outcome = { error: error.message };
    }
    ran.push(outcome);
    return outcome;
  });
}

/**
 * Edits a design as a student's actions in the Studio do, for fixtures that build repairs and mistakes. Each returns a
 * new design. A tactic is recorded as the editor records it (`reviseTactic` in editor-experiments.mjs): the design
 * gains a `tacticApplications` record, and replicas exist only when the design is elaborated.
 */
async function designTools() {
  const analysis = await engine;
  const component = (design, id) => design.instances.find(instance => instance.id === id);
  function tactic(design, request) {
    const applications = design.tacticApplications ?? [];
    const proposal = analysis.planTactic({ ...design, tacticApplications: applications }, request);
    const recorded = { id: `tactic-${applications.length + 1}`, request: proposal.after.tacticApplications.at(-1).request };
    return { ...design, tacticApplications: [...applications, recorded] };
  }
  return {
    edit: changed,
    /** Allocate the component to a device. */
    move: (design, id, host) => changed(design, copy => { component(copy, id).host = host; }),
    /** Set the component's Waiting capacity property. */
    places: (design, id, count) => changed(design, copy => { component(copy, id).queue = count; }),
    /** Apply Replicate and distribute to the component: one replica for each entry of `hosts`. */
    replicate: (design, id, ingress, hosts) => tactic(design, {
      id: 'replicate-and-distribute', instanceId: id, ingressConnectionId: ingress,
      replicas: hosts.map((host, index) => ({ id: `${id}${index + 2}`, host })), requireDistinctHosts: false,
    }),
    /** Apply Increase waiting capacity to the component (or to one replica, by its id). */
    capacity: (design, id, capacity) => tactic(design, { id: 'increase-waiting-capacity', instanceId: id, capacity }),
  };
}

module.exports = { designText, busyWorkloads, gradingDesign, changed, exerciseFile, gradingExercise, engineRuns, designTools };

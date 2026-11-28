import type { ArchitectureModel, ExecutionMessage, ExecutionSample, ExecutionSequences } from './contracts.ts';

const maxReplications = 8;
const maxSamples = 128;
const maxMessages = 64;

/** Retain early arrivals per workload and across independent replications without using any draws. */
export class ExecutionRecorder {
  private readonly sequences: ExecutionSequences;
  private readonly arrivalsPerWorkload: number;

  constructor(model: ArchitectureModel, origins?: Readonly<Record<string, { reference: string }>>) {
    this.arrivalsPerWorkload = Math.min(8, Math.max(1,
      Math.floor(maxSamples / (model.workloads.length * Math.min(model.experiment.replications, maxReplications)))));
    this.sequences = {
      samples: [], truncated: false,
      participants: Object.fromEntries(model.instances.map(({ id, type, host }) =>
        [id, { type, host, reference: origins?.[id]?.reference ?? id }])),
    };
  }

  start(workloadId: string, request: string, replication: number, ordinal: number, startedAtMs: number): ExecutionSample | undefined {
    if (replication > maxReplications || ordinal > this.arrivalsPerWorkload || this.sequences.samples.length >= maxSamples) {
      this.sequences.truncated = true;
      return;
    }
    const sample = { workloadId, request, replication, startedAtMs, messages: [], truncated: false };
    this.sequences.samples.push(sample);
    return sample;
  }

  result(): ExecutionSequences {
    return this.sequences;
  }
}

export function appendExecutionMessage(sample: ExecutionSample, message: ExecutionMessage): void {
  if (sample.messages.length < maxMessages) sample.messages.push(message);
  else sample.truncated = true;
}

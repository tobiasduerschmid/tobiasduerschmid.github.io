/** A host's scheduling policies in the course's words, over the stored values; `arrival` is the default. */
export const schedulingLabels = {
  arrival: 'First come, first served',
  priority: 'Fixed priority',
  deadline: 'Earliest deadline first',
};

/** The policy a host record schedules by: its `scheduling`, or first come, first served when it has none. */
export const schedulingOf = host => host.scheduling ?? 'arrival';

/** The stored value of a chosen policy: first come, first served is the default and is not stored. */
export const storedScheduling = policy => (policy === 'arrival' ? undefined : policy);

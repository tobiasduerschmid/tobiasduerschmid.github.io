// The first run's flow, for a stage that draws the run moving (analyzeArchitecture's `flow` option): every hand-off a
// connection carries and every item's wait and service at a component, inside a window from the run's start. It is
// bounded twice, by the window and by a count of records, so a fast stream cannot make a run's result large.
import type { RunFlow } from './contracts.ts';
import { milliseconds } from './simulation-time.ts';
import type { Ticks } from './simulation-time.ts';

/** What a flow is recorded for: `windowMs` from the run's start, and at most `maxItems` records in all. */
export type FlowRequest = { windowMs: number; maxItems?: number };
export const FLOW_DEFAULT_MAX_ITEMS = 3000;

export class FlowRecorder {
  private readonly items: RunFlow['items'] = [];
  private readonly services: RunFlow['services'] = [];
  private readonly window: number;
  private readonly most: number;
  private truncated = false;

  constructor(private readonly request: FlowRequest) {
    this.window = request.windowMs;
    this.most = request.maxItems ?? FLOW_DEFAULT_MAX_ITEMS;
  }

  private room(): boolean {
    if (this.items.length + this.services.length < this.most) return true;
    this.truncated = true;
    return false;
  }

  /** A hand-off sent on `connection` at `sent`. */
  item(connection: string, sent: Ticks): void {
    const sentMs = milliseconds(sent);
    if (sentMs < this.window && this.room()) this.items.push({ connection, sentMs });
  }

  /** An item admitted at `instance` at `admitted`, served from `started` to `ended`. */
  service(instance: string, admitted: Ticks, started: Ticks, ended: Ticks): void {
    const admittedMs = milliseconds(admitted);
    if (admittedMs < this.window && this.room()) {
      this.services.push({ instance, admittedMs, startMs: milliseconds(started), endMs: milliseconds(ended) });
    }
  }

  result(): RunFlow {
    return { windowMs: this.window, items: this.items, services: this.services, truncated: this.truncated };
  }
}

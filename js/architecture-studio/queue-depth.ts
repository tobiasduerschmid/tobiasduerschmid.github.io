// Queue depth over time in the first run: for each waiting place (a component's queue, a connector's buffer), the
// deepest it got, when it first lost an item, and its depth in equal buckets over the observation window. The simulator
// samples the places after every event of the first replication; a bucket with no event keeps the depth before it.
import type { QueueDepth } from './contracts.ts';
import { milliseconds } from './simulation-time.ts';
import type { Ticks } from './simulation-time.ts';

/** The buckets the observation window is cut into. */
export const DEPTH_BUCKETS = 50;

type Place = {
  id: string;
  kind: 'component' | 'connector';
  capacity: number;
  depth: () => number;
  losses: () => number;
  seenLosses: number;
  firstLoss: Ticks | null;
  maxDepth: number;
  maxAt: Ticks;
  /** The deepest sample in each bucket, -1 where none fell. */
  series: number[];
  /** The last sample in each bucket, -1 where none fell. */
  ends: number[];
};

export class DepthRecorder {
  private readonly places = new Map<string, Place>();
  private readonly bucket: Ticks;

  constructor(private readonly start: Ticks, private readonly end: Ticks) {
    this.bucket = (end - start) / DEPTH_BUCKETS;
  }

  /**
   * A waiting place: `depth()` reads how many items wait in it, `losses()` how many it has lost so far. A place
   * registered again under the same id (a connector with a buffer per receiver) adds its capacity, depth and losses.
   */
  place(id: string, kind: Place['kind'], capacity: number, depth: () => number, losses: () => number): void {
    const known = this.places.get(id);
    if (known) {
      const [before, lostBefore] = [known.depth, known.losses];
      known.capacity += capacity;
      known.depth = () => before() + depth();
      known.losses = () => lostBefore() + losses();
      return;
    }
    this.places.set(id, { id, kind, capacity, depth, losses, seenLosses: 0, firstLoss: null, maxDepth: 0, maxAt: this.start,
      series: new Array(DEPTH_BUCKETS).fill(-1), ends: new Array(DEPTH_BUCKETS).fill(-1) });
  }

  /** Read every place at `now`, after an event. */
  sample(now: Ticks): void {
    if (now < this.start || now > this.end) return;
    const index = Math.min(DEPTH_BUCKETS - 1, Math.floor((now - this.start) / this.bucket));
    for (const place of this.places.values()) {
      const depth = place.depth();
      if (depth > place.maxDepth) {
        place.maxDepth = depth;
        place.maxAt = now;
      }
      if (depth > place.series[index]) place.series[index] = depth;
      place.ends[index] = depth;
      const losses = place.losses();
      if (losses > place.seenLosses) {
        place.seenLosses = losses;
        if (place.firstLoss === null) place.firstLoss = now;
      }
    }
  }

  result(): QueueDepth {
    return {
      fromMs: milliseconds(this.start), bucketMs: milliseconds(this.bucket),
      places: Array.from(this.places.values(), place => {
        let carry = 0;
        const series = place.series.map((value, index) => {
          // Until its first event, a bucket holds the depth the one before it ended with.
          const shown = Math.max(carry, value);
          if (place.ends[index] >= 0) carry = place.ends[index];
          return shown;
        });
        return { id: place.id, kind: place.kind, capacity: place.capacity, maxDepth: place.maxDepth,
          maxAtMs: milliseconds(place.maxAt),
          firstLossMs: place.firstLoss === null ? null : milliseconds(place.firstLoss), series };
      }),
    };
  }
}

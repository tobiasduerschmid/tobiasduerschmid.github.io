export enum EventPriority {
  HostState,
  ServiceFinish,
  Terminal,
  Delivery,
  Timeout,
}

/** Treat timestamps within one floating-point rounding unit as a declared boundary. */
export function atOrBefore(value: number, boundary: number): boolean {
  const rounding = Number.EPSILON * Math.max(Math.abs(value), Math.abs(boundary));
  return value <= boundary || value - boundary <= rounding;
}

type Event = {
  timeMs: number;
  priority: EventPriority;
  order: number;
  run: () => void;
};

function earlier(first: Event, second: Event): boolean {
  const order = first.timeMs - second.timeMs || first.priority - second.priority || first.order - second.order;
  return order < 0;
}

/** Stable calendar for one simulation replication. Each event is processed at most once. */
export class EventQueue {
  #heap: Event[] = [];
  #nextOrder = 0;

  add(timeMs: number, priority: EventPriority, run: () => void): void {
    const event = { timeMs, priority, run, order: this.#nextOrder++ };
    const heap = this.#heap;
    let position = heap.length;
    heap.push(event);
    while (position > 0) {
      const parent = Math.floor((position - 1) / 2);
      if (!earlier(event, heap[parent])) break;
      heap[position] = heap[parent];
      position = parent;
    }
    heap[position] = event;
  }

  next(): Event | undefined {
    const heap = this.#heap;
    const earliest = heap[0];
    const last = heap.pop();
    if (!last || heap.length === 0) return earliest;

    let position = 0;
    let child = 1;
    while (child < heap.length) {
      const right = child + 1;
      if (right < heap.length && earlier(heap[right], heap[child])) child = right;
      if (!earlier(heap[child], last)) break;
      heap[position] = heap[child];
      position = child;
      child = 2 * position + 1;
    }
    heap[position] = last;
    return earliest;
  }
}

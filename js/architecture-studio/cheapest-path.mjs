// The cheapest path between two states, for searches that have to be quick rather than perfect.

/** States in the order of their totals, the least first: a binary heap. */
function createQueue() {
  let states = [];
  let totals = [];
  const swap = (a, b) => {
    [states[a], states[b]] = [states[b], states[a]];
    [totals[a], totals[b]] = [totals[b], totals[a]];
  };
  const push = (state, total) => {
    let at = states.push(state) - 1;
    totals.push(total);
    for (let parent = (at - 1) >> 1; at > 0 && totals[parent] > totals[at]; parent = (at - 1) >> 1) {
      swap(at, parent);
      at = parent;
    }
  };
  return {
    push,
    pop() {
      swap(0, states.length - 1);
      const state = states.pop();
      totals.pop();
      for (let at = 0, least = 1; least < states.length; least = 2 * at + 1) {
        if (least + 1 < states.length && totals[least + 1] < totals[least]) least += 1;
        if (totals[least] >= totals[at]) break;
        swap(at, least);
        at = least;
      }
      return state;
    },
    /** Sort the waiting states anew, by what `totalOf(state)` gives. */
    reorder(totalOf) {
      const waiting = states;
      [states, totals] = [[], []];
      for (const state of waiting) push(state, totalOf(state));
    },
    get size() { return states.length; },
  };
}

/** Out of patience, a search counts the way still to go this many times over what the way so far has cost. */
const haste = 200;
/** A search for something better than what there is gives up after this many times its patience. */
const lastTry = 3;

/**
 * The cheapest path (A*) from state `first` to state `last` of `count` numbered states, as `{ path, cost }`; null if there
 * is none. `visitNext(state, visit)` calls `visit(next, cost)` for every step, and `costToGo(state)` never exceeds what the
 * rest of the path really costs. A search that has looked at `patience` states makes straight for the end from where it
 * is, and the path it then finds is not always the cheapest. With a `limit` it looks for a cheaper path only, and may give up.
 * `isClosedIn()` tells whether the end cannot be reached at all; it is asked before the search looks everywhere in vain.
 */
export function cheapestPath({ count, first, last, visitNext, costToGo, isClosedIn }, { limit = Infinity, patience = Infinity } = {}) {
  const costs = new Float64Array(count).fill(Infinity);
  const cameFrom = new Int32Array(count).fill(-1);
  const done = new Uint8Array(count);
  const open = createQueue();
  let looked = 0;
  let state = first;
  const totalOf = at => costs[at] + costToGo(at) * (looked < patience ? 1 : haste);
  const visit = (next, price) => {
    const reached = costs[state] + price;
    if (done[next] || reached >= costs[next] || reached + costToGo(next) >= limit) return;
    costs[next] = reached;
    cameFrom[next] = state;
    open.push(next, totalOf(next));
  };
  costs[first] = 0;
  open.push(first, totalOf(first));
  while (open.size && (limit === Infinity || looked < patience * lastTry)) {
    state = open.pop();
    if (done[state]) continue;
    if (state === last) {
      const path = [];
      for (let at = last; at !== -1; at = cameFrom[at]) path.unshift(at);
      return { path, cost: costs[last] };
    }
    done[state] = 1;
    looked += 1;
    if (looked === patience) {
      if (isClosedIn()) return null;
      open.reorder(totalOf);
    }
    visitNext(state, visit);
  }
  return null;
}

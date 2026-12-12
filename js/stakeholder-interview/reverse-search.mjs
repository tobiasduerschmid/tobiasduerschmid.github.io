// Search a dense cue list without copying it, including on browsers predating Array.findLast.
export function findLastIndex(items, matches) {
  for (let i = items.length - 1; i >= 0; i--) {
    if (matches(items[i])) return i;
  }
  return -1;
}

export function findLast(items, matches) {
  const index = findLastIndex(items, matches);
  return index < 0 ? undefined : items[index];
}

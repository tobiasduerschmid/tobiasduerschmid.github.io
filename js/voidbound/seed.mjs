/** A whole number for a name. Whatever is drawn from it is the same on every replay. */
export function seedOf(name) {
  let seed = 0;
  for (const letter of name) seed = (seed*31+letter.charCodeAt(0)) % 65521;
  return seed;
}

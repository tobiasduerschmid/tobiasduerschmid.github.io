// The moving second cut shares the three-dimensional sets of the held studies.

export async function invention(tools) {
  const { experiments } = await import('./film-experiments.mjs');
  return experiments(tools);
}

export async function discovery(tools) {
  const { firstAppearance } = await import('./film-first-appearance.mjs');
  return firstAppearance(tools);
}

export async function choices(tools) {
  const { selecting } = await import('./film-choosing.mjs');
  return selecting(tools);
}

export async function cabin(tools) {
  const { goldenCabin } = await import('./film-golden-cabin.mjs');
  return goldenCabin(tools);
}

export async function fleet(tools) {
  const { crossing } = await import('./film-crossing.mjs');
  return crossing({...tools,story:true});
}

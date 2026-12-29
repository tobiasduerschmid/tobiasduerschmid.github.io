// Two views of the same ship. Keep the late exterior out of the loading
// path for the survey bay and the preceding probe camera.
export async function docks(tools){
  return (await import('./film-homecoming-bay.mjs')).pressureBay(tools);
}
export async function exterior(tools){
  return (await import('./film-homecoming-ship.mjs')).flight(tools);
}

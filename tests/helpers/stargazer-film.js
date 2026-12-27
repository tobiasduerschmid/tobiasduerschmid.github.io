const { expect } = require('@playwright/test');

// The picture is aria-hidden. Use the player's picture hook to exclude the
// controls, rounding inward so a fading edge never occupies a partial pixel.
async function pictureBounds(film) {
  const picture = film.locator('[data-film-picture]');
  await expect(picture.locator('canvas').first()).toBeVisible();
  const { x: left, y: top, width, height } = await picture.boundingBox();
  const x = Math.ceil(left), y = Math.ceil(top);
  return { x, y, width: Math.floor(left+width)-x, height: Math.floor(top+height)-y };
}

/** Playback checks shared by the opening and the clip after Dead Air. */
function filmPlayer(title) {
  const film = page => page.getByRole('dialog', { name: title, exact: true });
  const recording = (page, name) => film(page).locator(`[data-film-${name}]`).evaluate(
    ({ currentTime, paused, playbackRate }) => ({ at: currentTime, paused, rate: playbackRate }));
  const playsFrom = (page, seconds) => expect.poll(async () => (await recording(page, 'sound')).at,
    { timeout: 40000 }).toBeGreaterThan(seconds);

  async function expectHeldPicture(page, scenes, from) {
    // Introductions can change the picture even within a scene.
    const next = scenes.flatMap(scene => [scene, ...(scene.introduces ?? [])]).find(({ at }) => at > from);
    const captions = film(page).getByRole('button', { name: 'Captions', exact: true });
    await captions.press('Enter');
    await expect(captions).toHaveAttribute('aria-pressed', 'false');
    const clip = await pictureBounds(film(page));
    const before = await page.screenshot({ clip });
    const { at } = await recording(page, 'sound');
    await playsFrom(page, at+1.5);
    const after = await page.screenshot({ clip });
    expect((await recording(page, 'sound')).at, 'both frames precede the next picture').toBeLessThan(next.at);
    expect(after.equals(before), 'the picture holds while the voices continue').toBe(true);
    await captions.press('Enter');
    await expect(captions).toHaveAttribute('aria-pressed', 'true');
  }
  return { film, recording, playsFrom, expectHeldPicture };
}

module.exports = { filmPlayer };

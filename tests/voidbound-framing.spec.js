const { test, expect } = require('@playwright/test');

// Measure the shared camera through the still player. Its transparent images
// expose both portrait bounds without depending on the GPU or a pixel snapshot.
for (const [width, height, minimum] of [
  [1280, 720, .29], [390, 844, .57], [320, 568, .48], [667, 375, .24], [568, 320, .24],
]) {
  test.describe(`Narration at ${width} × ${height}`, () => {
    test.use({ viewport:{ width,height } });

    test('the roll call leaves room for both faces, the name and the controls', async ({ page }) => {
      await page.emulateMedia({ reducedMotion:'reduce' });
      await page.goto('/games/stargazer/');
      const film = page.getByRole('dialog');
      const advance = film.getByRole('button', { name:'Next scene' });
      await film.getByRole('button', { name:'Play intro' }).click();
      await advance.click();
      await advance.click();
      // The last introduction has the widest nameplate. Check it in the
      // smallest side gutter, where it may need to wrap onto four lines.
      const name = film.getByText(width === 568 ? 'Mara Chawla Chief engineer' : 'Minho Ko Captain', { exact:true });
      await expect(name).toBeVisible({ timeout:22000 });
      await expect(film.locator('img[data-narrator]')).toBeVisible();
      await film.getByRole('button', { name:'Pause', exact:true }).press('Enter');
      await expect(name).toBeInViewport({ ratio:1 });
      const box = await film.evaluate(dialog => {
        const rectangles = {};
        for (const selector of ['.opening-tools','.crew-name','img[data-speaker]',
          'img[data-narrator]','.opening-copy > div','.actions']) {
          rectangles[selector] = dialog.querySelector(selector).getBoundingClientRect().toJSON();
        }
        return rectangles;
      });
      const label = box['.crew-name'];
      // The squares may overlap where they are empty. The people in them may not.
      const outline = ({ left, right, top, bottom, width:square },inner) => ({ top, bottom, square,
        left:left+(inner === 'left' ? square/6 : 0), right:right-(inner === 'right' ? square/6 : 0) });
      const left = outline(box['img[data-narrator]'],'right');
      const right = outline(box['img[data-speaker]'],'left');
      expect(label.top).toBeGreaterThanOrEqual(box['.opening-tools'].bottom);
      expect(label.bottom).toBeLessThanOrEqual(right.top);
      const caption = box['.opening-copy > div'];
      expect(label.left >= caption.right || label.bottom <= caption.top).toBe(true);
      expect(left.right).toBeLessThan(right.left);
      for (const portrait of [left,right]) {
        expect(portrait.square).toBeGreaterThanOrEqual(width * minimum);
        expect(portrait.top).toBeGreaterThanOrEqual(box['.opening-tools'].bottom);
        for (const copy of [caption,box['.actions']]) {
          expect(portrait.bottom <= copy.top+1 || portrait.left >= copy.right-1 ||
            portrait.right <= copy.left+1).toBe(true);
        }
      }
    });
  });
}

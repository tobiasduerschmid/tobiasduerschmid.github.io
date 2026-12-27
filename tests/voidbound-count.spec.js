const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({
  viewport: { width: 1600, height: 900 }, reducedMotion: 'no-preference',
  launchOptions: { ...chromiumLaunchOptions(), args: process.platform === 'darwin'
    ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'] },
});

// Surfaces lit by the star, directly or by its sunlit planet. Each sample
// is read where that light dominates: the brightest quarter of a rock is
// its lit face, the chair's back is lit through the window.
const sunlit = {
  ocean: { x: 990, y: 333, width: 100, height: 72 },
  clouds: { x: 1240, y: 338, width: 155, height: 88 },
  rock: { x: 325, y: 128, width: 44, height: 35, litFace: true },
  chair: { x: 740, y: 480, width: 120, height: 60 },
};

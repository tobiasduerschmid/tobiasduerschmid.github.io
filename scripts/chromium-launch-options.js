// Launch options for every Chromium that the tests and scripts start.
// Playwright's bundled browsers can be missing (for example after a Playwright
// upgrade); PLAYWRIGHT_CHROME_EXECUTABLE then names an installed Chrome.
function chromiumLaunchOptions() {
  const executablePath = process.env.PLAYWRIGHT_CHROME_EXECUTABLE;
  return executablePath ? { executablePath } : {};
}

// Launch options for a spec that measures WebGL pictures: headless Chromium has
// no WebGL2 without these flags on some machines, and the spec would then skip.
// A spec's launch options replace the config's, so these include the shared ones.
function graphicsLaunchOptions() {
  const graphics = process.platform === 'darwin'
    ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'];
  return { ...chromiumLaunchOptions(), args: ['--mute-audio', ...graphics] };
}

module.exports = { chromiumLaunchOptions, graphicsLaunchOptions };

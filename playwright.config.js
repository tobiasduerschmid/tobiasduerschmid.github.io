// @ts-check
const { defineConfig, devices } = require('@playwright/test');
const { chromiumLaunchOptions } = require('./scripts/chromium-launch-options');

const requestedJekyllPort = process.env.JEKYLL_PORT || '4000';
const jekyllPort = /^\d+$/.test(requestedJekyllPort) ? requestedJekyllPort : '4000';
const jekyllHost = '127.0.0.1';
const serveBuiltSite = process.env.PLAYWRIGHT_SERVE_BUILT_SITE === '1';
const defaultWebServerTimeoutMs = 10 * 60 * 1000;
const requestedWebServerTimeoutMs = process.env.PLAYWRIGHT_WEB_SERVER_TIMEOUT_MS;
const parsedWebServerTimeoutMs = Number(requestedWebServerTimeoutMs);
const webServerTimeoutMs = /^\d+$/.test(requestedWebServerTimeoutMs || '')
  && Number.isSafeInteger(parsedWebServerTimeoutMs)
  && parsedWebServerTimeoutMs > 0
  ? parsedWebServerTimeoutMs
  : defaultWebServerTimeoutMs;

module.exports = defineConfig({

  webServer: {
    // The command to start your local server
    command: serveBuiltSite
      ? `bundle exec jekyll serve --skip-initial-build --no-watch --host ${jekyllHost} --port ${jekyllPort}`
      : `make test-run JEKYLL_PORT=${jekyllPort}`,

    // The URL Playwright will ping to check if the server is ready.
    // It waits for a 200 OK response before starting tests.
    url: `http://${jekyllHost}:${jekyllPort}`,

    // If true, it won't try to start a new server if one is already running on that port.
    // Highly recommended for local development to save time.
    reuseExistingServer: !process.env.CI,

    // Optional: How long to wait for the server to start before timing out (in milliseconds)
    // A clean build of this content-heavy site can exceed five minutes on CI.
    // Keep a finite startup bound while allowing slower runners to override it.
    timeout: webServerTimeoutMs,
  },

  testDir: './tests',
  // Run tests sequentially since we're hitting a single local server
  workers: 1,
  // Retry once on CI
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://${jekyllHost}:${jekyllPort}`,
    // Fail fast on page errors
    actionTimeout: 10000,
    launchOptions: chromiumLaunchOptions(),
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'tutorial-llm-firefox',
      testMatch: /(tutorial-llm(?:-model-upgrade)?|browser-llm-sharing|tutor-diagrams|code-specification-tutorial)\.spec\.js/,
      use: { ...devices['Desktop Firefox'], launchOptions: {} },
    },
    {
      name: 'gym-mobile-firefox',
      testMatch: /se-gym-mobile-start\.spec\.js/,
      use: { ...devices['Desktop Firefox'], launchOptions: {} },
    },
    {
      name: 'interview-opening-firefox',
      testMatch: /stakeholder-interview(?:-(opening|avatars|notes|scenery|speech|layout))?\.spec\.js/,
      // Firefox can start image requests while the HTML parser is still inside a template.
      grep: /pausing scenery holds the painted frame|loads each [46]K painting once|6K painting|keeps 4K paintings sharp|a slow shot keeps its predecessor|preloads interview scenes|a slow moving layer|first two questions fit|magnifying the interview|speech moves the lips at 200% zoom|reduced motion shows scenery as paused|bold works before typing|layout fixed between scenes|Ari reads the first greeting|starting the briefing enters full screen|opens fullscreen from the scenario list|15-second jumps cross exchanges|briefing highlights the current sentence|on-scene captions/,
      use: { ...devices['Desktop Firefox'], launchOptions: {} },
    },
    {
      name: 'avatar-firefox',
      testMatch: /se-gym-hero-(artifacts|representation)\.spec\.js/,
      grep: /Selecting a beard paints|Beards remain attached|Full beard shapes stay below|Detached and hidden avatar templates/,
      // Hidden SVG geometry differs between engines; exercise the beard fix
      // in Firefox without duplicating the entire site's Chromium suite.
      use: { ...devices['Desktop Firefox'], launchOptions: {} },
    },
    {
      name: 'observer-firefox',
      testMatch: /(observer-animation|uml-readable-sizing)\.spec\.js/,
      grep: /changing UML emphasis|diagram text stays paragraph-sized|diagram text follows a doubled/,
      use: { ...devices['Desktop Firefox'], launchOptions: {} },
    },
  ],
});

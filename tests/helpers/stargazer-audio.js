// WEBrick returns 304 for a matching If-Range when the player seeks, leaving
// Chromium without the requested audio bytes. Routing disables the browser
// cache for this test context while the real server still serves the media.
async function serveStargazerAudio({ context }) {
  await context.route(url => /^\/assets\/voidbound\/.*\.(mp3|m4a)$/.test(url.pathname), route => route.continue());
}

module.exports = { serveStargazerAudio };

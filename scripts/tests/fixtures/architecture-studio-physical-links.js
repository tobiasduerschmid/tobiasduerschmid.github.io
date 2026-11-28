// Isolate CPU, queue, and protocol timing in analytical test cases. Zero-byte tokens
// and zero propagation make these explicit duplex links cost zero simulated time.
function zeroTransitNetwork(event, ...pairs) {
  return {
    eventSizes: { [event]: 0 },
    networkLinks: pairs.map(([from, to]) => ({
      id: `${from}-${to}`, from, to, bidirectional: true, latencyMs: 0, bandwidthMbps: 1,
    })),
  };
}

module.exports = { zeroTransitNetwork };

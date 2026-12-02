/**
 * Named network profiles and payload size classes. A document stores numbers only; these names fill them in and are
 * recognized again when the numbers match exactly.
 */
export const networkProfiles = Object.freeze([
  { id: 'lan', label: 'LAN', bandwidthMbps: 1000, latencyMs: 0.2 },
  { id: 'wifi', label: 'Wi-Fi', bandwidthMbps: 100, latencyMs: 2 },
  { id: 'internet', label: 'Internet', bandwidthMbps: 50, latencyMs: 40 },
  { id: 'mobile', label: 'Mobile', bandwidthMbps: 10, latencyMs: 80 },
  { id: 'satellite', label: 'Satellite', bandwidthMbps: 2, latencyMs: 600 },
].map(entry => Object.freeze(entry)));

export const sizeClasses = Object.freeze([
  { id: 'signal', label: 'Signal', bytes: 128 },
  { id: 'record', label: 'Record', bytes: 1024 },
  { id: 'document', label: 'Document', bytes: 102400 },
  { id: 'media', label: 'Media', bytes: 10485760 },
].map(entry => Object.freeze(entry)));

/** The profile of a host without a declared site, and of a new site. */
export const defaultProfile = networkProfiles[0];
/** The payload of an event type without a declared size. */
export const defaultSizeClass = sizeClasses[1];
/** The site every host without a `site` field belongs to. */
export const implicitSiteId = 'Local';

/** The id of the profile with exactly these numbers, or 'custom'. */
export function profileFor(latencyMs, bandwidthMbps) {
  return networkProfiles.find(profile => profile.latencyMs === latencyMs && profile.bandwidthMbps === bandwidthMbps)?.id ?? 'custom';
}

/** The id of the size class with exactly this many bytes, or 'custom'. */
export function sizeClassFor(bytes) {
  return sizeClasses.find(size => size.bytes === bytes)?.id ?? 'custom';
}

/** Milliseconds a lane is busy sending a payload: bytes * 8 bits over bandwidth in megabits per second. */
export function serializationMs(bytes, bandwidthMbps) {
  return bytes * 8 / (1000 * bandwidthMbps);
}

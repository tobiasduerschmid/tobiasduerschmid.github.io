import { validateArchitecture } from './analysis.mjs';
import { unusedId } from './diagram-edit-utils.mjs';

export const networkIn = 'network-in';
export const networkOut = 'network-out';
export const isNetworkPort = id => id === networkIn || id === networkOut;
export const networkLinkId = id => `network-link:${id}`;
export const networkSettingsId = 'network-settings:configuration';

export function requireNetworkEndpoint(handle, port) {
  if (handle.item.kind !== 'host' || handle.port.id !== port) {
    throw new Error('Choose a physical host network port.');
  }
  return handle.item.record.id;
}

export function addNetworkLink(model, from, to) {
  const source = requireNetworkEndpoint(from, networkOut);
  const destination = requireNetworkEndpoint(to, networkIn);
  if (source === destination) throw new Error('A network link must join two different physical hosts.');
  const links = model.networkLinks ??= [];
  const id = unusedId('network', links.map(link => link.id));
  links.push({ id, from: source, to: destination, latencyMs: 0, bandwidthMbps: 100 });
  const [issue] = validateArchitecture(model);
  if (issue) throw new Error(issue.message);
  return { select: { kind: 'edge', id: networkLinkId(id) } };
}

export function renameNetworkHost(model, before, after) {
  for (const link of model.networkLinks ?? []) {
    if (link.from === before) link.from = after;
    if (link.to === before) link.to = after;
  }
}

export function updateNetworkSettings(model, { eventSizes }) {
  if (Object.keys(eventSizes).length) model.eventSizes = eventSizes;
  else delete model.eventSizes;
}

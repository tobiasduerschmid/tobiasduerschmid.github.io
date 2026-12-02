import { messageTransit, siteOf, siteTable, validateArchitecture } from './analysis.mjs';
import { connectorAttachmentRole } from './diagram-connectors.mjs';
import { unusedId } from './diagram-edit-utils.mjs';
import { defaultProfile, implicitSiteId, networkProfiles } from './network-profiles.mjs';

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

/** `networkModel` 'explicit' adds an empty link list; 'sites' removes the list (the form confirms before discarding links). */
export function updateNetworkSettings(model, { eventSizes, networkModel }) {
  if (eventSizes !== undefined) {
    if (Object.keys(eventSizes).length) model.eventSizes = eventSizes;
    else delete model.eventSizes;
  }
  if (networkModel === 'explicit') model.networkLinks ??= [];
  if (networkModel === 'sites') delete model.networkLinks;
}

export const siteLinkOut = 'site-link-out';
export const siteLinkIn = 'site-link-in';
export const isSitePort = id => id === siteLinkOut || id === siteLinkIn;
export const siteNodeId = id => `site:${id}`;
export const siteLinkEdgeId = id => `site-link:${id}`;

/** Sites drawn in Deployment: every declared site and the implicit Local site while a device is in it. */
export function drawnSites(model) {
  const table = siteTable(model);
  const used = new Set(model.hosts.map(siteOf));
  const declared = new Set((model.sites ?? []).map(site => site.id));
  return [...table.values()].filter(site => declared.has(site.id) || used.has(site.id));
}

export function addSite(model) {
  const id = unusedId('Site', [...siteTable(model).keys()]);
  (model.sites ??= []).push({ id, latencyMs: defaultProfile.latencyMs, bandwidthMbps: defaultProfile.bandwidthMbps });
  return id;
}

function requireSiteEndpoint(handle, port) {
  if (handle.item.kind !== 'site' || handle.port.id !== port) throw new Error('Connect a site’s Site link handle to another site.');
  return handle.item.record.id;
}

/** A new connection between sites starts with the Internet profile. */
export function addSiteLink(model, from, to) {
  const source = requireSiteEndpoint(from, siteLinkOut);
  const destination = requireSiteEndpoint(to, siteLinkIn);
  if (source === destination) throw new Error('A site link must join two different sites.');
  const links = model.siteLinks ??= [];
  const id = unusedId('link', links.map(link => link.id));
  const internet = networkProfiles.find(profile => profile.id === 'internet');
  links.push({ id, from: source, to: destination, latencyMs: internet.latencyMs, bandwidthMbps: internet.bandwidthMbps });
  const [issue] = validateArchitecture(model);
  if (issue) throw new Error(issue.message);
  return { select: { kind: 'edge', id: siteLinkEdgeId(id) } };
}

/** Edit a site's numbers or id. The implicit Local site becomes a declared site when it is first edited. */
export function updateSite(model, siteId, { id = siteId, latencyMs, bandwidthMbps }) {
  const site = siteTable(model).get(siteId);
  if (!(model.sites ?? []).some(item => item.id === siteId)) (model.sites ??= []).push(site);
  if (id !== siteId) {
    if (siteTable(model).has(id)) throw new Error('Another site already has that ID.');
    for (const host of model.hosts) if (siteOf(host) === siteId) host.site = id;
    for (const link of model.siteLinks ?? []) {
      if (link.from === siteId) link.from = id;
      if (link.to === siteId) link.to = id;
    }
  }
  Object.assign(site, { id, latencyMs, bandwidthMbps });
  return siteNodeId(id);
}

export function removeSite(model, siteId) {
  if (model.hosts.some(host => siteOf(host) === siteId)
    || model.siteLinks?.some(link => link.from === siteId || link.to === siteId)) {
    throw new Error('This site still has devices or site links. Move its devices to another site and remove its site links first.');
  }
  model.sites = (model.sites ?? []).filter(site => site.id !== siteId);
  if (!model.sites.length) delete model.sites;
}

export function removeSiteLink(model, link) {
  model.siteLinks = model.siteLinks.filter(item => item !== link);
  if (!model.siteLinks.length) delete model.siteLinks;
}

/** A host in the implicit Local site has no `site` field, so documents without sites keep their shape. */
export function placeHostInSite(host, siteId) {
  if (siteId === implicitSiteId) delete host.site;
  else host.site = siteId;
}

const transitMs = new Intl.NumberFormat('en', { maximumFractionDigits: 3 });

/**
 * Where a top-level hand-off from an output to an input runs: the two hosts, the event, and the unloaded time of one
 * message. Undefined when both ends run on one host or an end is not a top-level instance.
 */
export function messageCrossing(model, fromAddress, toAddress) {
  const [fromId, fromPort] = fromAddress.split('.');
  const [toId] = toAddress.split('.');
  const source = model.instances.find(item => item.id === fromId);
  const target = model.instances.find(item => item.id === toId);
  if (!source || !target || source.host === target.host) return undefined;
  const event = model.types.find(type => type.id === source.type)?.outputs.find(port => port.id === fromPort)?.event;
  if (!event) return undefined;
  let transit = null;
  try {
    transit = messageTransit(model, source.host, target.host, event);
  } catch {
    // A draft that does not validate has no defined network yet; the crossing is still worth naming.
  }
  const time = transit ? `${transitMs.format(transit.ms)} ms per ${event}` : `no route for ${event}`;
  return { fromHost: source.host, toHost: target.host, event, transit,
    sentence: `crosses ${source.host} to ${target.host}, ${time}` };
}

/** The distinct host crossings of a top-level connector: every sender attachment to every receiver attachment. */
export function connectorCrossings(model, connector) {
  const arms = connector.attachments.map(arm => ({ arm, role: connectorAttachmentRole(model, connector, arm) }));
  const senders = arms.filter(({ role }) => role?.direction === 'input').map(({ arm }) => arm.endpoint);
  const receivers = arms.filter(({ role }) => role?.direction === 'output').map(({ arm }) => arm.endpoint);
  const crossings = new Map();
  for (const from of senders) for (const to of receivers) {
    const crossing = messageCrossing(model, from, to);
    if (crossing) crossings.set(`${crossing.fromHost}>${crossing.toHost}`, crossing);
  }
  return [...crossings.values()];
}

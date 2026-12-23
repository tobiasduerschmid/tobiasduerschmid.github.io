import { eventTypeOrder, siteTable, usesSites } from './analysis.mjs';
import { eventTypePayload, payloadText, shownEventTypes } from './event-type-edits.mjs';
import {
  fieldGrid, idOptions, node, numberField, readFields, selectField, setOptions, setTimeRows, subgroup, wrapField,
} from './editor-forms.mjs';
import { disclosure } from './diagram-properties-controls.mjs';
import { identifierField } from './diagram-properties-controls.mjs';
import { addFieldHint, studioHint } from './editor-hints.mjs';
import { defaultSizeClass, networkProfiles, profileFor } from './network-profiles.mjs';

export const networkLimits = 'Whole messages are forwarded: no packets, protocol overhead, loss, or congestion control.';
const customOption = { value: 'custom', label: 'Custom' };

/**
 * Delay and bandwidth with a Profile select that fills both. The select only helps: the document stores the numbers,
 * and the select reads Custom whenever they match no profile.
 */
export function profileFields(record, { delayLabel = 'Delay (ms)' } = {}) {
  const options = [...networkProfiles.map(profile => ({ value: profile.id, label: profile.label })), customOption];
  const profile = selectField('Profile', options, profileFor(record.latencyMs, record.bandwidthMbps));
  const latencyMs = numberField(delayLabel, record.latencyMs, { max: 1e12 });
  const bandwidthMbps = numberField('Bandwidth (Mbps)', record.bandwidthMbps, { min: .001, max: 1e9 });
  profile.control.addEventListener('change', () => {
    const chosen = networkProfiles.find(item => item.id === profile.control.value);
    if (!chosen) return;
    latencyMs.control.value = String(chosen.latencyMs);
    bandwidthMbps.control.value = String(chosen.bandwidthMbps);
  });
  const recognize = () => { profile.control.value = profileFor(latencyMs.read(), bandwidthMbps.read()); };
  latencyMs.control.addEventListener('input', recognize);
  bandwidthMbps.control.addEventListener('input', recognize);
  addFieldHint(bandwidthMbps, 'network');
  return { profile, numbers: { latencyMs, bandwidthMbps } };
}

function siteProperties(form, site) {
  const id = identifierField('Site ID', site.id);
  const { profile, numbers } = profileFields(site);
  form.append(node('p', 'Each device in this site sends on its own outgoing lane with this delay and bandwidth.', 'studio-help'),
    fieldGrid({ id, profile, ...numbers }));
  return () => ({ id: id.read(), ...readFields(numbers) });
}

function siteLinkProperties(form, link, model) {
  const sites = [...siteTable(model).keys()].map(value => ({ value }));
  const destinations = source => sites.filter(site => site.value !== source);
  const fields = {
    id: identifierField('Site link ID', link.id),
    from: selectField('From site', sites, link.from),
    to: selectField('To site', destinations(link.from), link.to),
  };
  fields.from.control.addEventListener('change', () => {
    setOptions(fields.to.control, destinations(fields.from.read()), fields.to.read(), 'Choose a different site');
  });
  const { profile, numbers } = profileFields(link);
  form.append(node('p', 'Messages cross in either direction, each direction on its own lane.', 'studio-help'),
    fieldGrid({ ...fields, profile, ...numbers }));
  const outages = linkOutages(form, link);
  return () => ({ ...readFields({ ...fields, ...numbers }), outages: outages.read() });
}

function linkProperties(form, link, model) {
  const hostOptions = idOptions(model.hosts);
  const destinations = source => hostOptions.filter(host => host.value !== source);
  const bidirectional = node('input');
  bidirectional.type = 'checkbox';
  bidirectional.checked = link.bidirectional ?? false;
  const fields = {
    id: identifierField('Link ID', link.id),
    from: selectField('From device', hostOptions, link.from),
    to: selectField('To device', destinations(link.from), link.to),
    latencyMs: numberField('Propagation delay (ms)', link.latencyMs, { max: 1e12 }),
    bandwidthMbps: numberField('Bandwidth (Mbps)', link.bandwidthMbps, { min: .001, max: 1e9 }),
    bidirectional: wrapField('Bidirectional (independent lanes)', bidirectional,
      () => bidirectional.checked ? true : link.bidirectional === undefined ? undefined : false),
  };
  fields.from.control.addEventListener('change', () => {
    setOptions(fields.to.control, destinations(fields.from.read()), fields.to.read(), 'Choose a different device');
  });
  addFieldHint(fields.bandwidthMbps, 'network');
  form.append(fieldGrid(fields));
  const outages = linkOutages(form, link);
  return () => ({ ...readFields(fields), outages: outages.read() });
}

/** A link's outages at a set time, in a disclosure of their own. */
function linkOutages(form, link) {
  const group = disclosure('Outages');
  form.append(group);
  if (link.outages?.length) group.open = true;
  return setTimeRows(group, link.outages ?? [], {
    help: 'An outage at a set time is the same in every run. Messages that reach the link meanwhile wait and cross when it is back.',
    label: 'outage at a set time', start: 'Starts at (ms)', length: 'Lasts (ms)',
  });
}

function knownEvents(model) {
  const componentEvents = model.types.flatMap(type => [...type.inputs, ...type.outputs].map(port => port.event));
  const connectorEvents = (model.connectorTypes ?? []).flatMap(type => type.roles.map(role => role.event));
  return [...new Set([...componentEvents, ...connectorEvents, ...Object.keys(model.eventSizes ?? {}), ...shownEventTypes(model)])]
    .sort((a, b) => a.localeCompare(b));
}

/** A blank size of a type that inherits one says so, as the field's description. */
function describeInherited(field, model, order, event) {
  const payload = eventTypePayload(model, event, order);
  if (payload.inherited === undefined && !payload.conflict) return;
  const help = node('p', `Blank: ${payloadText(payload)}.`, 'studio-help');
  help.id = `${field.control.id}-inherited`;
  field.control.setAttribute('aria-describedby', help.id);
  field.wrapper.append(help);
}

const networkModels = [{ value: 'sites', label: 'Sites' }, { value: 'explicit', label: 'Explicit links' }];

function networkModelField(model) {
  const field = selectField('Network model', networkModels, usesSites(model) ? 'sites' : 'explicit');
  field.control.addEventListener('change', async () => {
    if (field.read() !== 'sites' || !model.networkLinks?.length) return;
    const count = model.networkLinks.length;
    const confirmed = await window.SebookConfirmation.confirm({
      title: 'Use sites instead of explicit links?',
      message: `Saving removes ${count} device ${count === 1 ? 'link' : 'links'}. Devices then reach each other through their sites.`,
      confirmLabel: 'Use sites', trigger: field.control,
    });
    if (!confirmed) field.control.value = 'explicit';
  });
  return field;
}

function settingsProperties(form, model) {
  const networkModel = networkModelField(model);
  form.append(fieldGrid({ networkModel }), node('p', networkLimits, 'studio-help'));
  form.append(node('p', usesSites(model)
    ? 'Events on the same device stay local. Between devices of one site, a message takes the sender’s outgoing lane and the site’s delay. Between sites, it also crosses each site link on the quickest chain.'
    : 'Events on the same device stay local. For a transfer between devices, connect a Network output to a Network input. A return trip needs a route back.', 'studio-help'));
  const order = eventTypeOrder(model);
  const fields = Object.fromEntries(knownEvents(model).map(event => {
    const field = numberField(`${event} size (bytes)`, model.eventSizes?.[event], { integer: true, optional: true, max: 1e9 });
    describeInherited(field, model, order, event);
    return [event, field];
  }));
  const sizes = subgroup('Event sizes');
  sizes.querySelector('legend').after(studioHint('network'));
  sizes.append(node('p', `A blank size uses ${defaultSizeClass.bytes} bytes. Enter 0 for an event with no bytes to transmit.`, 'studio-help'), fieldGrid(fields));
  form.append(sizes);
  return () => ({ networkModel: networkModel.read(),
    eventSizes: Object.fromEntries(Object.entries(readFields(fields)).filter(([, value]) => value !== null)) });
}

export function networkProperties(form, item, model) {
  if (item.kind === 'network-link') return linkProperties(form, item.record, model);
  if (item.kind === 'site') return siteProperties(form, item.record);
  if (item.kind === 'site-link') return siteLinkProperties(form, item.record, model);
  return settingsProperties(form, model);
}

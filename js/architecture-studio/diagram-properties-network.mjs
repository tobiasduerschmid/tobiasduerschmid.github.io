import { fieldGrid, idOptions, node, numberField, readFields, selectField, setOptions, subgroup, wrapField } from './editor-forms.mjs';
import { identifierField } from './diagram-properties-controls.mjs';
import { addFieldHint, studioHint } from './editor-hints.mjs';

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
  return () => readFields(fields);
}

function knownEvents(model) {
  const componentEvents = model.types.flatMap(type => [...type.inputs, ...type.outputs].map(port => port.event));
  const connectorEvents = (model.connectorTypes ?? []).flatMap(type => type.roles.map(role => role.event));
  return [...new Set([...componentEvents, ...connectorEvents, ...Object.keys(model.eventSizes ?? {})])].sort((a, b) => a.localeCompare(b));
}

function settingsProperties(form, model) {
  form.append(node('p', 'Events on the same device stay local. For a transfer between devices, connect a Network output to a Network input. A return trip needs a route back.', 'studio-help'));
  const fields = Object.fromEntries(knownEvents(model).map(event => [event,
    numberField(`${event} size (bytes)`, model.eventSizes?.[event], { integer: true, optional: true, max: 1e9 }),
  ]));
  const sizes = subgroup('Event sizes');
  sizes.querySelector('legend').after(studioHint('network'));
  sizes.append(node('p', 'A blank size uses 1024 bytes. Enter 0 for an event with no bytes to transmit.', 'studio-help'), fieldGrid(fields));
  form.append(sizes);
  return () => ({ eventSizes: Object.fromEntries(Object.entries(readFields(fields)).filter(([, value]) => value !== null)) });
}

export function networkProperties(form, item, model) {
  if (item.kind === 'network-link') return linkProperties(form, item.record, model);
  return settingsProperties(form, model);
}

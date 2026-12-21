import { editRows, fieldGrid, numberField, readFields, selectField, textField, wrapField } from './editor-forms.mjs';

const choice = (value, label = value) => ({ value, label });

function outputs(inspection) {
  const { model, assemblySourceMap, occurrences } = inspection;
  const types = new Map(model.types.map(type => [type.id, type]));
  const occurrencePorts = occurrences.flatMap(occurrence => occurrence.outputs.map(port =>
    choice(`${occurrence.id}.${port.id}`, `${occurrence.id}.${port.id} (${port.event})`)));
  const memberPorts = model.instances.flatMap(instance => types.get(instance.type).outputs.map(port => {
    const address = `${assemblySourceMap.instances[instance.id].reference}.${port.id}`;
    return choice(address, `${address} (${port.event})`);
  }));
  return [...occurrencePorts, ...memberPorts];
}

export function renderTacticFields(target, inspection, application, onChange) {
  const { model, assemblySourceMap } = inspection;
  const { request } = application;
  const instanceChoices = model.instances.map(instance => choice(assemblySourceMap.instances[instance.id].reference));
  const links = mode => model.connections.filter(link => !mode || link.mode === mode).map(link => {
    const source = assemblySourceMap.connections[link.id];
    return choice(source.reference, `${source.reference} (${source.from} → ${source.to})`);
  });
  const applicationId = textField('Tactic application ID', application.id);
  applicationId.control.pattern = '[A-Za-z][A-Za-z0-9_\\-]{0,39}';
  const waitingCapacity = () => numberField('Waiting capacity', request.capacity, { integer: true, max: 10000 });
  const targetInstance = () => selectField('Target instance', instanceChoices, request.instanceId);
  let fields;
  let replicas;
  target.replaceChildren();

  if (request.id === 'replicate-and-distribute') {
    const distinct = document.createElement('input');
    distinct.type = 'checkbox';
    distinct.checked = request.requireDistinctHosts !== false;
    fields = {
      instanceId: targetInstance(),
      ingressConnectionId: selectField('Ingress connection', links(), request.ingressConnectionId),
      requireDistinctHosts: wrapField('Place replicas on distinct hosts', distinct, () => distinct.checked),
    };
    target.append(fieldGrid({ applicationId, ...fields }));
    replicas = editRows(target, {
      label: 'replica', initial: request.replicas, onChange,
      createDefault: () => ({ id: '', host: '' }),
      make(group, replica) {
        const spare = document.createElement('input');
        spare.type = 'checkbox';
        spare.checked = replica.standby === true;
        const row = {
          id: textField('Replica ID', replica.id),
          host: selectField('Replica host', model.hosts.map(host => choice(host.id)), replica.host),
          standby: wrapField('Warm spare', spare, () => spare.checked),
        };
        group.append(fieldGrid(row));
        // A warm spare is marked `standby: true`; a replica that serves from the start has no mark.
        return { read: () => {
          const { standby, ...placement } = readFields(row);
          return standby ? { ...placement, standby: true } : placement;
        } };
      },
    });
  } else {
    fields = request.id === 'decouple-blocking' ? {
      connectionId: selectField('Blocking connection', links('call'), request.connectionId),
      delayMs: numberField('Transfer delay (ms)', request.delayMs),
      capacity: waitingCapacity(),
      workloadId: selectField('Workload', model.workloads.map(workload => choice(workload.id)), request.workloadId),
      branchCompletion: selectField('Branch completion', outputs(inspection), request.branchCompletion),
      branchDeadlineMs: numberField('Branch deadline (ms)', request.branchDeadlineMs),
    } : { instanceId: targetInstance(), capacity: waitingCapacity() };
    target.append(fieldGrid({ applicationId, ...fields }));
  }

  return {
    focus: () => applicationId.control.focus(),
    read: () => {
      const parameters = readFields(fields);
      if (replicas) parameters.replicas = replicas.rows.map(row => row.read());
      return { id: applicationId.read(), request: { id: request.id, ...parameters } };
    },
  };
}

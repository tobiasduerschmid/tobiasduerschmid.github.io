// How the shape of a head stands in a file: a table as JSON, and after it the bytes of all lists of numbers. All first bytes of a list lie together, then all second ones and so on, because then they pack much better. Each number comes back exactly as it was.

const kinds = { Float32Array, Float64Array, Uint8Array, Uint16Array, Uint32Array, Int16Array, Int32Array, Int8Array }, isList = value => ArrayBuffer.isView(value), align = 8;

/** The shape of a head as somebody works it out, in its two grades { fine, compact }, as bytes. Lists that both share stand there once. */
export function packHead(shapes) {
  const lists = [], known = new Map();
  let size = 0;
  function put(list) {
    const bytes = new Uint8Array(list.buffer, list.byteOffset, list.byteLength), same = lists.findIndex(({ kind, bytes:other }) => kind === list.constructor.name && other.length === bytes.length && other.every((v, i) => v === bytes[i]));
    if (same >= 0) return same;
    lists.push({ kind:list.constructor.name, bytes, at:size, many:list.length });
    size += Math.ceil(bytes.length/align)*align;
    return lists.length-1;
  }
  const told = value => isList(value) ? { list:known.get(value) ?? (known.set(value, put(value)), known.get(value)) } : Array.isArray(value) ? value.map(told) : value && typeof value === 'object' ? { of:Object.fromEntries(Object.entries(value).map(([key, one]) => [key, told(one)])) } : value;
  const about = new TextEncoder().encode(JSON.stringify({ shapes:told(shapes), lists:lists.map(({ kind, at, many }) => ({ kind, at, many })) })), from = Math.ceil((4+about.length)/align)*align, all = new Uint8Array(from+size);
  new DataView(all.buffer).setUint32(0, about.length, true);
  all.set(about, 4);
  for (const { kind, bytes, at, many } of lists) { const wide = kinds[kind].BYTES_PER_ELEMENT; for (let i = 0; i < many; i++) for (let k = 0; k < wide; k++) all[from+at+k*many+i] = bytes[wide*i+k]; }
  return all;
}
/** And back: the shape in one of its grades. */
export function unpackHead(bytes, compact) {
  const long = new DataView(bytes).getUint32(0, true), { shapes, lists } = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, long))), from = Math.ceil((4+long)/align)*align, made = new Map();
  function list(n) {
    if (!made.has(n)) {
      const { kind, at, many } = lists[n], wide = kinds[kind].BYTES_PER_ELEMENT, packed = new Uint8Array(bytes, from+at, wide*many), own = new Uint8Array(wide*many);
      for (let k = 0; k < wide; k++) for (let i = 0, to = k, first = k*many; i < many; i++, to += wide) own[to] = packed[first+i];
      made.set(n, new kinds[kind](own.buffer));
    }
    return made.get(n);
  }
  const back = value => Array.isArray(value) ? value.map(back) : value && typeof value === 'object' ? 'list' in value ? list(value.list) : Object.fromEntries(Object.entries(value.of).map(([key, one]) => [key, back(one)])) : value;
  return back(shapes.of[compact ? 'compact' : 'fine']);
}

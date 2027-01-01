"""Finds and decompresses the compressed buffers (editor bulk data) inside an Unreal .uasset, without Unreal.
Format: FCompressedBuffer (Engine/Source/Runtime/Core/Private/Compression/CompressedBuffer.cpp), big-endian 64-byte header,
then one big-endian uint32 compressed size per block, then the blocks. Method 3 = Oodle (decoded with the Oodle library that ships with the engine)."""
import ctypes, struct, sys
OODLE = '/Users/Shared/Epic Games/UE_5.9/Engine/Source/Runtime/OodleDataCompression/Sdks/2.9.16/lib/Mac/liboo2coremac64.2.9.16.dylib'
MAGIC = bytes.fromhex('b7756362')
_lib = None
def _oodle():
    global _lib
    if _lib is None:
        _lib = ctypes.CDLL(OODLE)
        _lib.OodleLZ_Decompress.restype = ctypes.c_int64
        _lib.OodleLZ_Decompress.argtypes = [ctypes.c_char_p, ctypes.c_int64, ctypes.c_char_p, ctypes.c_int64] + [ctypes.c_int] * 3 + [ctypes.c_void_p, ctypes.c_int64, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_int64, ctypes.c_int]
    return _lib
def payloads(data):
    """Yields (offset, raw bytes) for every compressed buffer in the file."""
    at = -1
    while True:
        at = data.find(MAGIC, at + 1)
        if at < 0: return
        magic, crc, method, compressor, level, exponent, blocks, raw, packed = struct.unpack_from('>IIBBBBIQQ', data, at)
        if method not in (0, 2, 3) or raw == 0 or raw > 1 << 34 or packed > len(data) - at + 64: continue
        if method == 0:
            yield at, data[at + 64: at + 64 + raw]; continue
        sizes = struct.unpack_from(f'>{blocks}I', data, at + 64)
        cursor, block, out = at + 64 + 4 * blocks, 1 << exponent, bytearray()
        ok = True
        for i, size in enumerate(sizes):
            want = min(block, raw - len(out))
            piece = data[cursor: cursor + size]; cursor += size
            if size == want: out += piece; continue
            buffer = ctypes.create_string_buffer(want)
            got = _oodle().OodleLZ_Decompress(piece, size, buffer, want, 1, 0, 0, None, 0, None, None, None, 0, 3)
            if got != want: ok = False; break
            out += buffer.raw
        if ok: yield at, bytes(out)
if __name__ == '__main__':
    data = open(sys.argv[1], 'rb').read()
    for at, raw in payloads(data):
        print(at, len(raw), raw[:48].hex())
        if len(sys.argv) > 2: open(f'{sys.argv[2]}.{at}.bin', 'wb').write(raw)

// Runs a vertex shader of the film without a browser and without a graphics card, to check in a test where it puts things.
// The words of a shader are almost those of C++, and clang knows vectors with .xyz. So the text is dressed as C++, compiled once and kept in the folder for temporary files.
//
//   const run = onPaper(vertexShader, { gives:{ gl_Position:4, on:2 } });     what is wanted from every corner: varyings or gl_Position, and how many numbers each has
//   const { gl_Position, on } = run(uniforms, attributes, count);            UNIFORMS as in three.js, { name:{ value } }. ATTRIBUTES: { name:(i) => [x, y, z, w] }
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const words = String.raw`
#include <cmath>
#include <cstdio>
#include <vector>
namespace paper {
typedef float vec2 __attribute__((ext_vector_type(2)));
typedef float vec3 __attribute__((ext_vector_type(3)));
typedef float vec4 __attribute__((ext_vector_type(4)));
typedef int ivec2 __attribute__((ext_vector_type(2)));
typedef int ivec4 __attribute__((ext_vector_type(4)));
static vec2 V2(float a) { return {a, a}; } static vec2 V2(float a, float b) { return {a, b}; } static vec2 V2(vec2 a) { return a; } static vec2 V2(vec3 a) { return a.xy; }
static vec3 V3(float a) { return {a, a, a}; } static vec3 V3(float a, float b, float c) { return {a, b, c}; } static vec3 V3(vec2 a, float b) { return {a.x, a.y, b}; } static vec3 V3(float a, vec2 b) { return {a, b.x, b.y}; } static vec3 V3(vec4 a) { return a.xyz; } static vec3 V3(vec3 a) { return a; }
static vec4 V4(float a) { return {a, a, a, a}; } static vec4 V4(float a, float b, float c, float d) { return {a, b, c, d}; } static vec4 V4(vec3 a, float b) { return {a.x, a.y, a.z, b}; } static vec4 V4(vec2 a, float b, float c) { return {a.x, a.y, b, c}; } static vec4 V4(vec2 a, vec2 b) { return {a.x, a.y, b.x, b.y}; } static vec4 V4(float a, vec2 b, float c) { return {a, b.x, b.y, c}; } static vec4 V4(float a, vec3 b) { return {a, b.x, b.y, b.z}; }
static ivec2 I2(int a, int b) { return {a, b}; } static ivec4 I4(vec4 a) { return __builtin_convertvector(a, ivec4); }
static const int sizeOf(float) { return 1; } static const int sizeOf(vec2) { return 2; } static const int sizeOf(vec3) { return 3; } static const int sizeOf(vec4) { return 4; }
#define FLOATS1(name, how) static float name(float x) { return how; } static vec2 name(vec2 a) { return {name(a.x), name(a.y)}; } static vec3 name(vec3 a) { return {name(a.x), name(a.y), name(a.z)}; } static vec4 name(vec4 a) { return {name(a.x), name(a.y), name(a.z), name(a.w)}; }
FLOATS1(sin, sinf(x)) FLOATS1(cos, cosf(x)) FLOATS1(sqrt, sqrtf(x)) FLOATS1(exp, expf(x)) FLOATS1(abs, fabsf(x)) FLOATS1(floor, floorf(x)) FLOATS1(sign, float(x > 0) - float(x < 0)) FLOATS1(tanh, tanhf(x)) FLOATS1(asin, asinf(x)) FLOATS1(acos, acosf(x)) FLOATS1(log, logf(x))
FLOATS1(fract, x - floorf(x)) FLOATS1(inversesqrt, 1.f/sqrtf(x))
static float atan(float x) { return atanf(x); } static float atan(float y, float x) { return atan2f(y, x); }
#define FLOATS2(name, how) static float name(float x, float y) { return how; } \
  static vec2 name(vec2 a, vec2 b) { return {name(a.x, b.x), name(a.y, b.y)}; } static vec3 name(vec3 a, vec3 b) { return {name(a.x, b.x), name(a.y, b.y), name(a.z, b.z)}; } static vec4 name(vec4 a, vec4 b) { return {name(a.x, b.x), name(a.y, b.y), name(a.z, b.z), name(a.w, b.w)}; } \
  static vec2 name(vec2 a, float b) { return name(a, V2(b)); } static vec3 name(vec3 a, float b) { return name(a, V3(b)); } static vec4 name(vec4 a, float b) { return name(a, V4(b)); } static vec2 name(float a, vec2 b) { return name(V2(a), b); } static vec3 name(float a, vec3 b) { return name(V3(a), b); } static vec4 name(float a, vec4 b) { return name(V4(a), b); }
FLOATS2(min, x < y ? x : y) FLOATS2(max, x > y ? x : y) FLOATS2(mod, x - y*floorf(x/y)) FLOATS2(step, y < x ? 0.f : 1.f) FLOATS2(pow, powf(x, y))
template<class V, class A, class B> static V clamp(V x, A a, B b) { return min(max(x, a), b); }
static float mix(float a, float b, float t) { return a + (b - a)*t; } template<class V, class S> static V mix(V a, V b, S t) { return a + (b - a)*t; }
static float smoothstep(float a, float b, float x) { float t = clamp((x - a)/(b - a), 0.f, 1.f); return t*t*(3.f - 2.f*t); }
static vec2 smoothstep(float a, float b, vec2 x) { return {smoothstep(a, b, x.x), smoothstep(a, b, x.y)}; } static vec3 smoothstep(float a, float b, vec3 x) { return {smoothstep(a, b, x.x), smoothstep(a, b, x.y), smoothstep(a, b, x.z)}; } static vec4 smoothstep(float a, float b, vec4 x) { return {smoothstep(a, b, x.x), smoothstep(a, b, x.y), smoothstep(a, b, x.z), smoothstep(a, b, x.w)}; }
static float dot(vec2 a, vec2 b) { return a.x*b.x + a.y*b.y; } static float dot(vec3 a, vec3 b) { return a.x*b.x + a.y*b.y + a.z*b.z; } static float dot(vec4 a, vec4 b) { return a.x*b.x + a.y*b.y + a.z*b.z + a.w*b.w; }
template<class V> static float length(V a) { return sqrtf(dot(a, a)); } template<class V> static float distance(V a, V b) { return length(a - b); } template<class V> static V normalize(V a) { return a/length(a); }
static vec3 cross(vec3 a, vec3 b) { return {a.y*b.z - a.z*b.y, a.z*b.x - a.x*b.z, a.x*b.y - a.y*b.x}; }
struct mat2 { vec2 c[2]; mat2(float a, float b, float d, float e) { c[0] = {a, b}; c[1] = {d, e}; } vec2 operator*(vec2 v) const { return c[0]*v.x + c[1]*v.y; } };
struct mat4;
struct mat3 { vec3 c[3]; mat3(vec3 a, vec3 b, vec3 d) { c[0] = a; c[1] = b; c[2] = d; } mat3(float s) { c[0] = {s, 0, 0}; c[1] = {0, s, 0}; c[2] = {0, 0, s}; } explicit mat3(const mat4 &m); vec3 &operator[](int i) { return c[i]; }
  vec3 operator*(vec3 v) const { return c[0]*v.x + c[1]*v.y + c[2]*v.z; } mat3 operator*(const mat3 &o) const { return mat3(*this*o.c[0], *this*o.c[1], *this*o.c[2]); } mat3 operator*(float s) const { return mat3(c[0]*s, c[1]*s, c[2]*s); } mat3 operator+(const mat3 &o) const { return mat3(c[0] + o.c[0], c[1] + o.c[1], c[2] + o.c[2]); } };
struct mat4 { vec4 c[4]; vec4 &operator[](int i) { return c[i]; }
  vec4 operator*(vec4 v) const { return c[0]*v.x + c[1]*v.y + c[2]*v.z + c[3]*v.w; } mat4 operator*(const mat4 &o) const { return {{*this*o.c[0], *this*o.c[1], *this*o.c[2], *this*o.c[3]}}; } mat4 operator*(float s) const { return {{c[0]*s, c[1]*s, c[2]*s, c[3]*s}}; } mat4 operator+(const mat4 &o) const { return {{c[0] + o.c[0], c[1] + o.c[1], c[2] + o.c[2], c[3] + o.c[3]}}; } };
inline mat3::mat3(const mat4 &m) { for (int i = 0; i < 3; i++) c[i] = m.c[i].xyz; }
struct sampler2D { int wide; std::vector<vec4> all; };
static vec4 texelFetch(const sampler2D &map, ivec2 at, int) { return map.all[at.y*map.wide + at.x]; }
static std::vector<float> numbers; static size_t next_ = 0;
static void read(float &a) { a = numbers[next_++]; } static void read(vec2 &a) { for (int i = 0; i < 2; i++) a[i] = numbers[next_++]; } static void read(vec3 &a) { for (int i = 0; i < 3; i++) a[i] = numbers[next_++]; } static void read(vec4 &a) { for (int i = 0; i < 4; i++) a[i] = numbers[next_++]; }
static void read(mat4 &a) { for (int i = 0; i < 4; i++) read(a.c[i]); } static void read(sampler2D &a) { a.wide = numbers[next_++]; a.all.resize(int(numbers[next_++])); for (vec4 &one : a.all) read(one); }
static std::vector<float> out_; static void give(float a) { out_.push_back(a); } template<class V> static void give(V a) { for (int i = 0; i < sizeOf(a); i++) out_.push_back(a[i]); }
static vec4 gl_Position; static float gl_PointSize; static int gl_VertexID;
`;
const SIZE = { float:1, vec2:2, vec3:3, vec4:4 };
/** Follows #ifdef, #ifndef, #if 1 and #else, because the declarations below are read from the text and not from the compiler. Nothing is defined. */
function chosen(text) {
  const on = [true];
  return text.split('\n').filter(line => {
    const word = /^\s*#\s*(ifdef|ifndef|if|else|endif)\b\s*(.*)/.exec(line);
    if (!word) return on.at(-1);
    const [, what, rest] = word;
    if (what === 'endif') on.pop();
    else if (what === 'else') { const was = on.pop(); on.push(on.at(-1) && !was); }
    else on.push(on.at(-1) && (what === 'ifndef' || what === 'if' && rest.trim() !== '0'));
    return false;
  }).join('\n');
}
/** Every name of a kind: [type, name, how many]. */
const declared = (text, kind) => [...text.matchAll(new RegExp(`\\b${kind}\\s+(\\w+)\\s+([^;]+);`, 'g'))].flatMap(([, type, names]) => names.split(',').map(name => { const [, plain, many] = /(\w+)\s*(?:\[(\d+)\])?/.exec(name); return [type, plain, many ? +many : 0]; }));

export function onPaper(vertexShader, { gives }) {
  // Matrices that three.js declares for every shader.
  const text = chosen((/\buniform mat4 modelMatrix\b/.test(vertexShader) ? '' : 'uniform mat4 modelMatrix, viewMatrix, projectionMatrix;\nattribute vec3 position, normal;\n') + vertexShader).replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const uniforms = declared(text, 'uniform'), attributes = declared(text, 'attribute');
  const code = text
    .replace(/\b(uniform|attribute|varying)\b/g, 'static')
    .replace(/\b(?:inout|out)\s+(\w+)\s+(?=\w+\s*\[)/g, '$1 ').replace(/\b(?:inout|out)\s+(\w+)/g, '$1 &').replace(/([(,]\s*)in\s+(?=\w)/g, '$1')
    .replace(/(?<![\w.])(\d+\.\d*|\.\d+)(e-?\d+)?(?!\w)/g, '$1$2f')
    .replace(/\bvec([234])\(/g, 'V$1(').replace(/\bivec([24])\(/g, 'I$1(')
    .replace('void main', 'static void main_');
  const program = `${words}\n${code}\nint run(char **files) {
    FILE *f = fopen(files[1], "rb"); fseek(f, 0, SEEK_END); numbers.resize(ftell(f)/4); rewind(f); fread(numbers.data(), 4, numbers.size(), f); fclose(f);
    int many = numbers[next_++];
    ${uniforms.map(([, name, list]) => list ? `for (int i = 0; i < ${list}; i++) read(${name}[i]);` : `read(${name});`).join('\n    ')}
    for (int i = 0; i < many; i++) { ${attributes.map(([, name]) => `read(${name});`).join(' ')} gl_VertexID = i; begin_(); main_(); ${Object.keys(gives).map(name => `give(${name});`).join(' ')} }
    f = fopen(files[2], "wb"); fwrite(out_.data(), 4, out_.size(), f); fclose(f);
    return 0;
  }
}
int main(int, char **files) { return paper::run(files); }`;
  // What a corner works out for itself starts afresh for the next one.
  const fresh = [...text.matchAll(/^(float|bool|vec[234])\s+(\w+)\s*(=\s*[^;(]+(?:\([^;]*\))?)?;/gm)].filter(([, , , start]) => start);
  const begins = `static void begin_() { ${fresh.map(([, type, name, start]) => `${name} ${start.replace(/\bvec([234])\(/g, 'V$1(').replace(/(?<![\w.])(\d+\.\d*|\.\d+)(?!\w)/g, '$1f')};`).join(' ')} }\n`;
  const whole = program.replace('\nint run(', '\n' + begins + 'int run('), name = join(tmpdir(), 'on-paper-' + createHash('sha1').update(whole).digest('hex').slice(0, 16));
  if (!existsSync(name)) {
    // Several tests may compile the same words at once. Only a finished program gets the name.
    const made = `${name}-${process.pid}`;
    writeFileSync(made + '.cpp', whole);
    execFileSync('clang++', ['-std=c++17', '-O2', '-w', '-o', made, made + '.cpp'], { stdio:['ignore', 'ignore', 'pipe'] });
    renameSync(made, name);
    rmSync(made + '.cpp');
  }
  return function run(values, corners, count) {
    const numbers = [count], push = value => { if (typeof value === 'number') numbers.push(value); else for (const x of value.elements ?? value.toArray?.() ?? value) numbers.push(x); };
    for (const [type, uniform, list] of uniforms) {
      const value = values[uniform]?.value;
      if (value === undefined) throw Error('No value for the uniform ' + uniform);
      if (type === 'sampler2D') { const { data, width, height } = value.image; numbers.push(width, width*height); for (const x of data) numbers.push(x); }
      else if (list) for (let i = 0; i < list; i++) push(value[i]);
      else push(value);
    }
    const head = numbers.length, wide = attributes.reduce((sum, [type]) => sum + SIZE[type], 0), all = new Float32Array(head + wide*count);
    all.set(numbers);
    let at = head;
    for (let i = 0; i < count; i++) for (const [type, attribute] of attributes) { const given = corners[attribute]?.(i) ?? [0, 0, 0, 1]; for (let k = 0; k < SIZE[type]; k++) all[at++] = given[k]; }
    const folder = mkdtempSync(join(tmpdir(), 'on-paper-run-')), asked = join(folder, 'in'), told = join(folder, 'out');
    try {
      writeFileSync(asked, all);
      execFileSync(name, [asked, told]);
      const bytes = readFileSync(told), out = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)), row = Object.values(gives).reduce((a, b) => a + b, 0), lists = Object.fromEntries(Object.entries(gives).map(([given, size]) => [given, new Float32Array(size*count)]));
      for (let i = 0; i < count; i++) { let from = i*row; for (const [given, size] of Object.entries(gives)) { for (let k = 0; k < size; k++) lists[given][size*i + k] = out[from + k]; from += size; } }
      return lists;
    } finally { rmSync(folder, { recursive:true }); }
  };
}

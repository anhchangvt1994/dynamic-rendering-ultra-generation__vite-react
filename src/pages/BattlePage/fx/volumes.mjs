// The painted layer under the sprites: one fragment shader per type family draws real-looking streams, auras and
// impacts (flame, forked lightning, flowing water, ice crystal, smoke, dust, wind, ...) from noise, not particles.
// volumeFor() turns a job into plain numbers; the shader (VOL_FRAG) does the painting on a quad that only covers the effect.
import { ease } from './motifs.mjs'

/** type → look of the stream/aura: 0 flame 1 lightning 2 water 3 ice 4 psychic 5 smoke 6 dust 7 wind 8 fairy 9 dragon 10 steel 11 plasma 12 toxic 13 vines */
export const STYLE_OF = {
  fire: 0, electric: 1, water: 2, ice: 3, psychic: 4, ghost: 5, dark: 5, ground: 6, rock: 6, flying: 7, fairy: 8,
  dragon: 9, steel: 10, normal: 11, fighting: 11, poison: 12, grass: 13, bug: 13,
}
/** How much of each style's light adds up instead of covering (1 = pure glow, 0 = paint). */
export const STYLE_ADD = [0.9, 1, 0.25, 0.45, 0.8, 0.35, 0.1, 0.5, 0.8, 0.85, 0.4, 0.85, 0.3, 0.55]
/** impact name → fill: 0 cloud 1 crossed slashes 2 claw marks 3 spikes 4 collapse 5 ripples 6 pillar; absent = points only */
export const KIND_OF = { burst: 0, bloom: 0, lotus: 0, ring: 5, ripple: 5, quake: 5, xslash: 1, claw: 2, jaws: 2, fist: 0, shatter: 3, glitter: 3, starburst: 3, implode: 4, pillar: 6 }
const STREAMS = new Set(['beam', 'bolt', 'spiral', 'helix', 'ribbon', 'comet', 'wave', 'rush'])

/** Plain numbers for one job at progress p, or null when the sprites alone draw it. ctx = { from, to, unit } in pixels. */
export function volumeFor(look, phase, p, ctx) {
  const u = ctx.unit
  const style = STYLE_OF[look.type] ?? 11
  const base = { style, add: STYLE_ADD[style], seed: look.seed % 1000, thick: look.thick, freq: look.turns, wob: look.wobble, unit: u, p, kind: -1, head: 0, tail: 1.5 }
  let box
  if (phase === 'cast') box = [ctx.from.x - 1.9 * u, ctx.from.y - 2.1 * u, 3.8 * u, 2.9 * u]
  else if (phase === 'impact') {
    const kind = KIND_OF[look.impact]
    if (kind == null) return null
    base.kind = kind
    box = [ctx.to.x - 2.4 * u, ctx.to.y - 2.4 * u, 4.8 * u, 4.8 * u]
  } else {
    if (!STREAMS.has(look.path)) return null
    const m = 1.5 * u
    const x0 = Math.min(ctx.from.x, ctx.to.x) - m
    const y0 = Math.min(ctx.from.y, ctx.to.y) - m
    box = [x0, y0, Math.abs(ctx.to.x - ctx.from.x) + 2 * m, Math.abs(ctx.to.y - ctx.from.y) + 2 * m]
    const melee = look.path === 'rush'
    base.head = ease(look.ease, Math.min(1, Math.max(0, p / 0.92)))
    base.tail = (0.9 + 2.4 * look.tail) * (melee ? 0.55 : 1)
    base.thick = look.thick * (melee ? 0.75 : 1)
  }
  return { ...base, phase: phase === 'cast' ? 0 : phase === 'travel' ? 1 : 2, box, from: [ctx.from.x - box[0], ctx.from.y - box[1]], to: [ctx.to.x - box[0], ctx.to.y - box[1]] }
}

export const VOL_VERT = `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

export const VOL_FRAG = `
  uniform vec2 uBox; uniform vec2 uFrom; uniform vec2 uTo;
  uniform float uUnit; uniform float uP; uniform float uPhase; uniform float uStyle; uniform float uKind;
  uniform float uSeed; uniform float uTime; uniform float uThick; uniform float uTail; uniform float uFreq; uniform float uWob; uniform float uAdd; uniform float uHead;
  uniform vec3 uCol; uniform vec3 uAcc;
  varying vec2 vUv;
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
  float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s; }
  float vor(vec2 p, float t){ vec2 i = floor(p), f = fract(p); float m = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = vec2(h21(i + g), h21(i + g + 37.7)); o = 0.5 + 0.5 * sin(t + 6.283 * o); m = min(m, length(g + o - f)); }
    return m; }
  // dark red → type colour → accent → white: the colour of heat, whatever the type
  vec3 ramp(float x){ vec3 c = mix(uCol * uCol * 0.45, uCol, smoothstep(0.0, 0.45, x)); c = mix(c, uAcc, smoothstep(0.4, 0.8, x)); return mix(c, vec3(1.0), smoothstep(0.85, 1.15, x)); }
  float slash(vec2 q, float ang, float len){ float c = cos(ang), s = sin(ang); vec2 r = vec2(c * q.x + s * q.y, -s * q.x + c * q.y);
    float a = r.x / max(len, 0.01); float w = 0.1 * (1.0 - abs(a)); return step(abs(a), 1.0) * exp(-pow(r.y / max(w, 0.004), 2.0)); }

  vec4 castFx(vec2 P, float t){
    float u = uUnit; vec2 c = uFrom + vec2(0.0, u * 0.32); vec2 q = (P - c) / vec2(u, u * 0.38);
    float rad = length(q), ang = atan(q.y, q.x);
    float env = smoothstep(0.0, 0.2, uP) * (1.0 - smoothstep(0.7, 1.0, uP));
    float R = 0.7 + 0.5 * smoothstep(0.0, 0.5, uP);
    float ring = exp(-pow((rad - R) * 7.0, 2.0));
    float rays = fbm(vec2(ang * (2.0 + uFreq) + t * (1.0 + uWob * 2.0), rad * 3.0 - t * 3.0));
    float flick = uStyle == 1.0 ? 0.6 + 0.4 * vn(vec2(t * 30.0, 1.0)) : 1.0;
    float I = env * flick * (ring * 1.1 + smoothstep(R, 0.0, rad) * (0.25 + 0.9 * rays));
    float cx = (P.x - uFrom.x) / u, cy = (c.y - P.y) / u;
    float colm = exp(-cx * cx * 1.6) * smoothstep(-0.1, 0.2, cy) * (1.0 - smoothstep(0.6, 1.7, cy));
    I += colm * fbm(vec2(cx * 2.0, cy * 2.4 - t * 3.0)) * env * 0.9;
    return vec4(ramp(clamp(I * 0.8, 0.0, 1.2)), I * 0.85);
  }

  vec4 travelFx(vec2 P, float t){
    float u = uUnit; vec2 ab = uTo - uFrom; float L = length(ab); vec2 dir = ab / max(L, 1.0); vec2 per = vec2(-dir.y, dir.x);
    vec2 q = P - uFrom; float s = dot(q, dir); float d = dot(q, per) / u;
    float r = (uHead * L - s) / u; float tail = uTail; float x = clamp(r / tail, 0.0, 1.0);
    float m = smoothstep(-0.4, 0.0, r) * (1.0 - smoothstep(tail * 0.75, tail, r));
    if (m <= 0.0) return vec4(0.0);
    float I = 0.0; vec3 col = uCol; float st = uStyle; float th = uThick;
    if (st < 0.5) {
      float w = mix(0.16, 0.5, x) * th; float n = fbm(vec2(r * 1.8 - t * 5.0, d * 2.2 + t * 1.3)) - 0.5; float dd = d + n * (0.25 + 0.9 * x);
      I = exp(-pow(dd / w, 2.0) * 1.3) * (1.0 - x) * 1.5 + exp(-pow(r + 0.1, 2.0) * 6.0) * exp(-d * d * 8.0) * 1.2; col = ramp(clamp(I * 0.9, 0.0, 1.2));
    } else if (st < 1.5) {
      for (int k = 0; k < 3; k++) { float fk = float(k);
        float off = (vn(vec2(r * 2.2 + t * 18.0 + fk * 7.3, fk * 3.1)) + 0.5 * vn(vec2(r * 5.0 - t * 25.0, fk)) - 0.75) * (1.1 + uWob) * (1.0 - 0.35 * fk);
        float dk = abs(d - off * 0.7); I += (exp(-dk * 30.0) + exp(-dk * 6.0) * 0.18) * (k == 0 ? 1.0 : 0.55) * (0.7 + 0.3 * vn(vec2(t * 40.0, fk))); }
      I *= (1.0 - x * 0.6); col = ramp(clamp(I * 0.85, 0.0, 1.2));
    } else if (st < 2.5) {
      float w = 0.52 * th * (1.0 - 0.3 * x); float edge = w + (fbm(vec2(r * 2.0 - t * 4.0, 3.0)) - 0.5) * 0.25; float body = smoothstep(edge, edge - 0.12, abs(d));
      float band = fbm(vec2(r * 3.0 - t * 6.0, d * 3.0 + t)); float foam = smoothstep(0.62, 0.8, band) * body + smoothstep(edge - 0.06, edge, abs(d)) * body * 0.9;
      I = body * (1.0 - x * 0.8); col = mix(mix(uCol * 0.55, uCol, band), uAcc, clamp(foam, 0.0, 1.0));
    } else if (st < 3.5) {
      float w = 0.42 * th * smoothstep(-0.35, 0.25, r) * (1.0 - x * 0.6); float body = 1.0 - smoothstep(0.0, 0.05, abs(d) - w);
      vec2 g = vec2(r * 3.0, d * 5.0) + uSeed; float v = vor(g, 0.0); float edge = 1.0 - smoothstep(0.0, 0.09, v);
      float sp = pow(vn(P * 0.25 + floor(t * 6.0)), 12.0) * 3.0;
      I = body * (0.55 + 0.45 * (1.0 - x)); col = mix(uCol, uAcc, clamp(edge + 0.3, 0.0, 1.0)) + vec3(1.0) * sp * body;
    } else if (st < 4.5) {
      float ph = r * (6.0 + uFreq) + d * d * 2.4 - t * 9.0; float bars = pow(0.5 + 0.5 * sin(ph), 4.0); float env = exp(-abs(d) * 1.1 / th) * (1.0 - x * 0.8);
      I = bars * env * 1.2 + exp(-(r * r * 2.0 + d * d * 3.0)) * 0.9; col = mix(uCol, uAcc, 0.5 + 0.5 * sin(r * 4.0 - t * 4.0));
    } else if (st < 5.5) {
      float w = 0.3 * th * (1.0 + x * 1.4); vec2 pp = vec2(r * 1.2 - t * 1.4, d * 1.6); float n = fbm(pp + fbm(pp * 1.7 + t * 0.5) * 1.6);
      I = smoothstep(w + 0.15, 0.0, abs(d) + (n - 0.5) * 0.7) * (1.0 - x) * (0.35 + 0.9 * n); col = uCol * (0.55 + 0.7 * n) + uAcc * pow(n, 4.0) * 0.6;
      float eye = exp(-(pow((r - 0.05) * 3.0, 2.0) + pow((abs(d) - 0.16) * 6.0, 2.0)) * 2.0); I += eye * 0.8; col = mix(col, uAcc, clamp(eye, 0.0, 1.0));
    } else if (st < 6.5) {
      float w = 0.32 * th * (1.0 + x * 1.2); vec2 pp = vec2(r * 1.4 - t * 1.0, d * 1.8); float n = fbm(pp + fbm(pp * 2.0) * 1.2);
      float body = smoothstep(w + 0.1, 0.0, abs(d) + (n - 0.5) * 0.6) * (1.0 - x); float deb = step(0.8, h21(floor(vec2(r * 9.0 - t * 6.0, d * 9.0)))) * step(abs(d), w * 1.2) * (1.0 - x);
      I = body * (0.5 + n) + deb * 0.9; col = mix(uCol * (0.45 + 0.6 * n), uAcc, clamp(deb + pow(n, 5.0), 0.0, 1.0));
    } else if (st < 7.5) {
      float lines = fbm(vec2(r * 0.35 - t * 3.0, d * 14.0)); float body = smoothstep(0.5, 0.85, lines) * exp(-d * d * 1.4 / th) * (1.0 - x);
      I = body * 1.25; col = mix(uCol, vec3(1.0), body);
    } else if (st < 8.5) {
      float wv = sin(r * uFreq * 1.5 - t * 8.0) * 0.35 * uWob * (0.3 + x); float dd = d - wv; float core = exp(-dd * dd * 30.0); float halo = exp(-dd * dd * 4.0) * 0.35;
      vec2 g = vec2(r * 5.0, d * 5.0); float st2 = max(0.0, 1.0 - length(fract(g) - 0.5) * 3.5) * step(0.8, h21(floor(g))) * (0.5 + 0.5 * sin(t * 12.0 + h21(floor(g)) * 6.28));
      I = (core + halo) * (1.0 - x) + st2 * (1.0 - x); col = mix(uCol, uAcc, clamp(core * 0.8 + st2, 0.0, 1.0));
    } else if (st < 9.5) {
      float ph = r * uFreq * 1.2 - t * 7.0;
      for (int k = 0; k < 2; k++) { float dd = d - sin(ph + 3.1416 * float(k)) * 0.38 * th * (0.5 + 0.5 * (1.0 - x)); I += exp(-dd * dd * 40.0) + exp(-dd * dd * 6.0) * 0.3; }
      float n = fbm(vec2(r * 2.0 - t * 4.0, d * 3.0)); I *= (0.6 + n) * (1.0 - x); col = ramp(clamp(I * 0.7 + n * 0.3, 0.0, 1.2));
    } else if (st < 10.5) {
      float w = 0.2 * th * (1.0 - 0.4 * x); float body = smoothstep(w, w - 0.05, abs(d)); float sheen = pow(0.5 + 0.5 * sin(r * 3.0 - t * 6.0), 8.0);
      I = body * (1.0 - x * 0.9) * (0.7 + sheen * 0.9) + exp(-(r * r + d * d) * 20.0) * 2.0; col = mix(uCol, vec3(1.0), sheen * 0.9) * (0.75 + 0.4 * (1.0 - abs(d) / w));
    } else if (st < 11.5) {
      float core = exp(-d * d * 35.0 / th); float halo = exp(-d * d * 5.0) * 0.4; float dia = pow(0.5 + 0.5 * cos(r * 7.0 - t * 5.0), 3.0) * 0.3;
      I = (core * (1.2 + dia) + halo) * (1.0 - x * 0.9); col = ramp(clamp(I * 0.8, 0.0, 1.2));
    } else if (st < 12.5) {
      float w = 0.3 * th * (1.0 + x * 1.3); vec2 pp = vec2(r * 1.2 - t * 1.4, d * 1.6); float n = fbm(pp + fbm(pp * 1.7 + t * 0.5) * 1.5);
      float body = smoothstep(w + 0.15, 0.0, abs(d) + (n - 0.5) * 0.7) * (1.0 - x); float v = vor(vec2(r * 2.6 - t * 1.5, d * 3.0), t); float bub = (1.0 - smoothstep(0.0, 0.05, abs(v - 0.17))) * step(abs(d), w * 1.3);
      I = body * (0.35 + 0.8 * n) + bub * 0.8 * (1.0 - x); col = mix(uCol * (0.5 + 0.6 * n), uAcc, clamp(bub, 0.0, 1.0));
    } else {
      for (int k = 0; k < 2; k++) { float fk = float(k); float dd = d - sin(r * uFreq * 1.4 - t * 4.0 + fk * 3.14) * 0.3 * (0.6 + 0.4 * uWob); I += exp(-dd * dd * 70.0) * (1.0 - x) + exp(-pow(fract(r * 2.0 - t + fk * 0.5) - 0.5, 2.0) * 60.0) * exp(-dd * dd * 20.0) * (1.0 - x) * 0.8; }
      col = mix(uCol * 0.7, uAcc, clamp(I * 0.6, 0.0, 1.0));
    }
    float head = exp(-(r * r * 0.8 + d * d * 3.0)) * 0.6 * uAdd; I += head; col = mix(col, uAcc, head);
    return vec4(col, I * m);
  }

  vec4 impactFx(vec2 P, float t){
    float u = uUnit; vec2 q = (P - uTo) / u; float rad = length(q); float p = uP; float eo = 1.0 - pow(1.0 - p, 3.0); float fade = pow(1.0 - p, 1.3);
    float ring = exp(-pow((rad - 1.5 * eo) * 5.0, 2.0)) * fade; float flash = exp(-rad * rad * 5.0) * pow(1.0 - p, 3.0) * 2.0; float I = 0.0; float k = uKind;
    if (k < 0.5) { float n = fbm(q * 2.2 + t * 0.7); I = smoothstep(1.4 * eo, 0.2 * eo, rad + (n - 0.5) * 0.7) * fade * (0.5 + n) + ring + flash; }
    else if (k < 1.5) { float a = 1.2 * eo; I = (slash(q, 0.7, a) + slash(q + vec2(0.0, 0.0), -0.7, a * smoothstep(0.1, 0.3, p))) * fade * 1.3 + flash * 0.5; }
    else if (k < 2.5) { float a = 1.3 * eo; for (int i = -1; i <= 1; i++) I += slash(q + vec2(float(i) * 0.1, float(i) * 0.38), -0.6, a * smoothstep(0.0, 0.25, p + float(i) * 0.06)); I = I * fade * 1.3 + flash * 0.4; }
    else if (k < 3.5) { float ang = atan(q.y, q.x); float sp = pow(0.5 + 0.5 * cos(ang * (5.0 + uFreq * 2.0) + float(uSeed)), 6.0); I = sp * smoothstep(2.0 * eo, 0.0, rad) * fade * 1.3 + ring * 0.6 + flash; }
    else if (k < 4.5) { float R = 1.6 * (1.0 - p); I = exp(-pow((rad - R) * 5.0, 2.0)) * (0.4 + p) + exp(-rad * rad * 8.0) * smoothstep(0.6, 1.0, p) * 2.0; }
    else if (k < 5.5) { vec2 e = vec2(q.x, q.y * 2.0); float er = length(e); for (int i = 0; i < 3; i++) { float qq = clamp((p - float(i) * 0.18) / 0.64, 0.0, 1.0); if (qq > 0.0) I += exp(-pow((er - (0.2 + 1.5 * (1.0 - pow(1.0 - qq, 3.0)))) * 6.0, 2.0)) * pow(1.0 - qq, 1.1); } I += flash * 0.6; }
    else { float yy = -q.y; float mk = smoothstep(-0.2, 0.1, yy) * smoothstep(3.0 * eo + 0.2, 2.0 * eo, yy); I = exp(-q.x * q.x * 14.0 / (0.4 + eo)) * mk * fade * 1.4 + ring * 0.7 + flash; }
    return vec4(ramp(clamp(I * 0.85, 0.0, 1.2)), I);
  }

  void main(){
    vec2 P = vUv * uBox; float t = uTime + uSeed * 0.001; vec4 r;
    if (uPhase < 0.5) r = castFx(P, t); else if (uPhase < 1.5) r = travelFx(P, t); else r = impactFx(P, t);
    float fo = 1.0 - smoothstep(0.88, 1.0, uP); if (uPhase > 0.5 && uPhase < 1.5) r.a *= fo * smoothstep(0.0, 0.06, uP);
    float I = clamp(r.a, 0.0, 1.5);
    gl_FragColor = vec4(r.rgb * I, min(I, 1.0) * (1.0 - uAdd));
  }`

/** Uniforms of one pooled volume material. */
export const volumeUniforms = (THREE) => ({
  uBox: { value: new THREE.Vector2() }, uFrom: { value: new THREE.Vector2() }, uTo: { value: new THREE.Vector2() },
  uUnit: { value: 1 }, uP: { value: 0 }, uPhase: { value: 0 }, uStyle: { value: 0 }, uKind: { value: 0 }, uSeed: { value: 0 }, uTime: { value: 0 },
  uThick: { value: 1 }, uTail: { value: 1 }, uFreq: { value: 2 }, uWob: { value: 0.5 }, uAdd: { value: 0.5 }, uHead: { value: 0 },
  uCol: { value: new THREE.Color() }, uAcc: { value: new THREE.Color() },
})

/** Puts a quad over the effect and fills its uniforms. col/acc are THREE.Colors. */
export function writeVolume(mesh, uniforms, v, time, col, acc) {
  const [x, y, w, h] = v.box
  mesh.position.set(x + w / 2, y + h / 2, 0)
  mesh.scale.set(w, h, 1)
  mesh.visible = true
  const U = uniforms
  U.uBox.value.set(w, h); U.uFrom.value.set(v.from[0], v.from[1]); U.uTo.value.set(v.to[0], v.to[1])
  U.uUnit.value = v.unit; U.uP.value = v.p; U.uPhase.value = v.phase; U.uStyle.value = v.style; U.uKind.value = v.kind; U.uSeed.value = v.seed; U.uTime.value = time
  U.uThick.value = v.thick; U.uTail.value = v.tail; U.uFreq.value = v.freq; U.uWob.value = v.wob; U.uAdd.value = v.add; U.uHead.value = v.head
  U.uCol.value.copy(col); U.uAcc.value.copy(acc)
}

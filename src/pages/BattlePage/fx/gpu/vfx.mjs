import { createQuadPool, hexRgb, jobProgress, toWorld } from './common.mjs'

/** Bespoke procedural set-pieces: dark ink outline + bright core so they read on daylight grass. */
export const VFX_KINDS = {
  tidal: 0, fissure: 1, psychic: 2, shadow: 3, barrage: 4, flame: 5, bolt: 6, frost: 7,
  grassy: 8, trickroom: 9, stat: 10, rain: 11, status: 12,
  gust: 13, leaf: 14, venom: 15, rock: 16, slash: 17, sparkle: 18, dragon: 19, inferno: 20,
}

const FRAG = `
  uniform float uTime;
  varying vec2 vLocal;
  varying vec4 vColor;
  varying vec4 vExtra;

  float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * vnoise(p); p = p * 2.03 + 17.0; a *= 0.5; } return v; }
  mat2 rot2(float a) { float c = cos(a); float s = sin(a); return mat2(c, -s, s, c); }

  vec3 colorRamp(float t, vec3 base) {
    vec3 c = mix(base * 0.3, base, smoothstep(0.0, 0.4, t));
    c = mix(c, mix(base, vec3(1.0), 0.72), smoothstep(0.35, 0.75, t));
    return mix(c, vec3(1.0), smoothstep(0.8, 1.0, t));
  }
  vec3 fireRamp(float t) {
    vec3 c = mix(vec3(0.3, 0.02, 0.0), vec3(0.95, 0.16, 0.02), smoothstep(0.0, 0.35, t));
    c = mix(c, vec3(1.0, 0.58, 0.07), smoothstep(0.3, 0.6, t));
    c = mix(c, vec3(1.0, 0.92, 0.55), smoothstep(0.6, 0.9, t));
    return mix(c, vec3(1.0), smoothstep(0.9, 1.0, t));
  }
  // d: 0 outside .. 1 deep inside. Soft dark-edged body with a gradient and a hot core (no hard cartoon outline).
  vec4 paint(float d, float core, vec3 base, vec3 hot, vec3 ink) {
    float a = smoothstep(0.26, 0.5, d);
    float body = smoothstep(0.46, 0.7, d);
    vec3 edge = mix(ink, base * 0.5, 0.65);
    vec3 c = mix(edge, base * (0.8 + 0.3 * d), body);
    c = mix(c, hot, clamp(core, 0.0, 1.0) * body);
    return vec4(c, a);
  }
  vec4 behind(vec4 o, vec3 c, float a) {
    float oa = o.a + a * (1.0 - o.a);
    vec3 rgb = (o.rgb * o.a + c * a * (1.0 - o.a)) / max(oa, 0.0001);
    return vec4(rgb, oa);
  }
  vec4 over(vec4 o, vec3 c, float a) {
    float oa = a + o.a * (1.0 - a);
    vec3 rgb = (c * a + o.rgb * o.a * (1.0 - a)) / max(oa, 0.0001);
    return vec4(rgb, oa);
  }

  vec4 kTidal(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    float front = mix(-0.72, 0.56, smoothstep(0.0, 0.85, prog));
    float x = p.x - front;
    float tail = smoothstep(-1.7, -0.5, x);
    float crestH = 0.56 + 0.08 * sin(uTime * 3.0 + seed);
    float rise = pow(smoothstep(-1.3, 0.0, x), 1.6);
    float ytop = -0.32 + (0.22 + crestH * rise) * tail + 0.04 * sin(p.x * 9.0 - uTime * 6.0);
    float lean = 0.28 * pow(clamp((p.y + 0.65) / (crestH + 0.3), 0.0, 1.0), 2.0);
    float dFront = (lean - x) * 3.0;
    float dTop = (ytop - p.y) * 3.0;
    float dBottom = (p.y + 0.52 + 0.05 * fbm(vec2(p.x * 6.0, uTime))) * 3.0;
    float sd = min(min(dFront, dTop), dBottom);
    float inside = smoothstep(0.0, 0.22, sd);
    float depth = clamp((ytop - p.y) / (crestH + 0.4), 0.0, 1.0);
    vec2 fq = vec2(p.x * 3.0 - uTime * 1.6, p.y * 5.0 + p.x * 1.5);
    float ridge = 1.0 - abs(fbm(fq + fbm(fq * 1.3 + uTime * 0.5) * 1.5) * 2.0 - 1.0);
    vec3 deep = vec3(0.02, 0.16, 0.42);
    vec3 shallow = mix(base, vec3(0.7, 0.95, 1.0), 0.5);
    vec3 col = mix(shallow, mix(base * 0.85, deep, smoothstep(0.2, 1.0, depth)), smoothstep(0.0, 0.5, depth));
    col += vec3(0.5, 0.8, 1.0) * pow(ridge, 6.0) * 0.5 * (1.0 - depth * 0.5);
    float edge = min(dTop, dFront) / 3.0;
    float foam = (1.0 - smoothstep(0.0, 0.2 + 0.15 * fbm(p * 7.0 + uTime * 2.0), edge)) + (1.0 - smoothstep(0.0, 0.12, dBottom / 3.0)) * 0.8;
    col = mix(col, vec3(0.96, 0.99, 1.0), clamp(foam, 0.0, 1.0));
    col += pow(max(0.0, ridge - 0.55), 3.0) * smoothstep(0.3, 0.8, sd) * 1.1;
    col *= mix(0.6, 1.0, smoothstep(0.0, 0.4, sd));
    vec4 o = vec4(col, inside * 0.95);
    vec2 g = (p - vec2(front, 0.0)) * vec2(9.0, 7.0) + vec2(uTime * 3.0, -uTime * 2.0);
    vec2 cell = floor(g);
    vec2 jit = vec2(h21(cell + seed), h21(cell + seed + 3.0)) * 0.6 + 0.2;
    float drop = (1.0 - smoothstep(0.12, 0.22, length(fract(g) - jit))) * step(0.72, h21(cell + seed + 7.0));
    float zone = (1.0 - smoothstep(0.0, 0.42, abs(x - 0.12))) * smoothstep(-0.1, 0.25, p.y - ytop + 0.3) * (1.0 - smoothstep(0.28, 0.68, p.y - ytop));
    o = over(o, vec3(0.85, 0.97, 1.0), drop * zone);
    o.a *= smoothstep(-1.0, -0.62, p.x) * smoothstep(1.0, 0.82, p.x);
    return o;
  }

  vec4 kFissure(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    vec2 q = p * vec2(1.0, 1.45);
    float r = length(q);
    float R = mix(0.1, 0.88, smoothstep(0.0, 0.7, prog));
    float n1 = fbm(q * 3.2 + seed);
    float n2 = fbm(q * 5.5 + 7.0 + seed);
    float w = 0.05 + (1.0 - smoothstep(0.0, 0.8, r)) * 0.05;
    float c = min(abs(n1 - 0.5), abs(n2 - 0.5) * 1.3);
    float fade = (1.0 - smoothstep(R * 0.68, R, r)) * smoothstep(0.0, 0.06, r);
    float crack = (1.0 - smoothstep(w * 0.4, w * 1.6, c)) * fade;
    float lava = (1.0 - smoothstep(0.0, w * 0.8, c)) * fade;
    float rim = (1.0 - smoothstep(w * 1.2, w * 3.2, c)) * fade;
    vec3 col = mix(mix(base * 0.7, vec3(0.45, 0.32, 0.2), 0.5), vec3(0.1, 0.06, 0.04), crack);
    vec3 glowc = mix(vec3(1.0, 0.35, 0.04), vec3(1.0, 0.85, 0.4), lava * lava);
    col = mix(col, glowc, lava * (0.65 + 0.35 * sin(uTime * 5.0 + r * 8.0)));
    vec4 o = vec4(col, max(rim * 0.8, crack));
    float dust = fbm(q * 3.5 + vec2(0.0, -uTime * 1.0)) * (1.0 - smoothstep(0.0, R, r)) * smoothstep(0.1, 0.5, prog) * (1.0 - smoothstep(0.7, 1.0, prog)) * 0.55;
    return over(o, vec3(0.62, 0.5, 0.36), dust);
  }

  vec4 kPsychic(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    float r = length(p);
    float a = atan(p.y, p.x);
    float grow = smoothstep(0.0, 0.3, prog);
    float core = exp(-r * r * 16.0) * grow * (0.8 + 0.2 * sin(uTime * 10.0));
    float waves = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float ph = fract(prog * 1.2 - fi * 0.3);
      float wob = fbm(vec2(a * 2.5 + fi * 3.0 + seed, uTime * 1.5)) * 0.14;
      waves += exp(-pow((r - ph * 0.76 - wob) * 16.0, 2.0)) * (1.0 - ph) * smoothstep(0.0, 0.08, ph);
    }
    float sp = fbm(vec2(a * 1.5 + r * 5.0 - uTime * 3.0, r * 4.0));
    float arms = smoothstep(0.55, 0.8, sp) * smoothstep(0.84, 0.18, r) * grow * 0.7;
    vec2 g = p * 8.0 + vec2(0.0, -uTime * 1.5);
    vec2 cell = floor(g);
    float mote = (1.0 - smoothstep(0.04, 0.1, length(fract(g) - vec2(h21(cell + seed), h21(cell + 3.0 + seed)) * 0.6 - 0.2))) * step(0.8, h21(cell + 7.0)) * smoothstep(0.86, 0.28, r) * grow;
    float t = clamp(core + waves * 0.8 + arms * 0.6 + mote, 0.0, 1.0);
    vec4 o = vec4(colorRamp(t, base), clamp(core * 1.2 + waves + arms + mote, 0.0, 1.0));
    return behind(o, base * 0.35, smoothstep(0.84, 0.1, r) * 0.28 * grow);
  }

  vec4 kShadow(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    float grow = smoothstep(0.0, 0.3, prog);
    float r = length(p);
    vec2 w = vec2(cos(uTime * 0.8), sin(uTime * 0.7)) * 0.3;
    float n = fbm(p * 3.2 + w + seed) + 0.5 * fbm(p * 6.4 - w);
    float R = (0.48 + 0.12 * sin(uTime * 3.0)) * grow;
    float d = R - r + (n - 0.68) * 0.44;
    float body = smoothstep(-0.02, 0.12, d);
    float wisp = smoothstep(-0.22, 0.0, d) * (1.0 - body) * 0.55;
    float rim = smoothstep(0.0, 0.1, d) * (1.0 - smoothstep(0.1, 0.28, d));
    vec3 col = mix(vec3(0.03, 0.0, 0.07), vec3(0.18, 0.03, 0.3), smoothstep(0.1, 0.5, n));
    col = mix(col, mix(base, vec3(1.0, 0.5, 0.95), 0.5), rim * 0.9);
    vec2 e1 = (p - vec2(-0.15, 0.05) * grow) * vec2(1.0, 2.4);
    vec2 e2 = (p - vec2(0.15, 0.05) * grow) * vec2(1.0, 2.4);
    float eyes = max(1.0 - smoothstep(0.04, 0.1, length(e1)), 1.0 - smoothstep(0.04, 0.1, length(e2))) * smoothstep(0.1, 0.3, grow);
    col = mix(col, vec3(1.0, 0.75, 1.0), eyes);
    float al = max(max(body * 0.97, wisp), eyes) * smoothstep(0.96, 0.76, r);
    return vec4(col, al);
  }

  vec4 kBarrage(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    float r = length(p);
    float a = atan(p.y, p.x);
    float t = prog;
    float flash = exp(-r * r * (7.0 + t * 28.0)) * (1.0 - smoothstep(0.0, 0.5, t));
    float R = mix(0.1, 0.82, 1.0 - pow(1.0 - t, 2.5));
    float ringN = fbm(vec2(a * 3.0 + seed, r * 4.0));
    float ring = exp(-pow((r - R) * (15.0 + t * 6.0), 2.0)) * (1.0 - t) * (0.7 + 0.5 * ringN);
    float u = a / 6.2831853 * 18.0 + seed;
    float id = floor(u);
    float f = fract(u) - 0.5;
    float len = (0.34 + 0.44 * h11(id + seed)) * smoothstep(0.0, 0.35, t);
    float streak = (1.0 - smoothstep(0.0, 0.08 * max(0.0, 1.0 - r / max(len, 0.01)), abs(f))) * step(0.12, r) * step(r, len) * (1.0 - smoothstep(0.5, 1.0, t));
    float cloud = fbm(p * 3.2 + seed) * smoothstep(R, R * 0.25, r) * (1.0 - t * 0.7) * smoothstep(0.0, 0.2, t);
    float heat = clamp(flash * 1.2 + ring * 0.6 + streak * 0.8 + cloud * 0.3, 0.0, 1.0);
    vec4 o = vec4(colorRamp(heat, base), clamp(flash + ring + streak + cloud * 0.8, 0.0, 1.0));
    return behind(o, base * 0.3, cloud * 0.45);
  }

  vec4 kFlame(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    // Organic fire jet (Flamethrower / Heat Wave stream): billowing rounded fireball head, licking turbulent tongues, zero box clipping
    float x = p.x * 0.5 + 0.5;
    float head = smoothstep(0.0, 0.7, prog) * 0.86;
    float tail = smoothstep(0.58, 0.98, prog) * 0.72;
    float xEnv = smoothstep(head + 0.1, head - 0.18, x) * smoothstep(tail, tail + 0.14, x) * smoothstep(0.12, 0.22, x) * smoothstep(0.98, 0.76, x);
    float width = mix(0.12, 0.46, pow(clamp(x / max(head, 0.08), 0.0, 1.0), 0.7)) * (1.0 - 0.35 * smoothstep(0.72, 0.96, x));
    vec2 q = vec2(x * 5.2 - uTime * 6.5, p.y * 2.8) + seed * 0.3;
    float n1 = fbm(q + fbm(q * 1.7 - vec2(uTime * 2.2, 0.0)) * 1.15);
    float n2 = fbm(q * 2.4 - vec2(uTime * 4.0, 0.0));
    float yWob = (n1 - 0.5) * 0.42 * x;
    float jet = (1.0 - abs(p.y - yWob) / max(width, 0.05)) * xEnv;
    // Rolling fireball head at the leading tip so the front is billowing fire, never a straight cut
    vec2 headPos = vec2(head * 2.0 - 1.0, (n1 - 0.5) * 0.16);
    float headDist = length((p - headPos) * vec2(1.3, 1.55));
    float blossom = smoothstep(0.52, 0.05, headDist + (n2 - 0.5) * 0.25) * smoothstep(0.0, 0.15, prog) * (1.0 - smoothstep(0.78, 1.0, prog));
    float dens = clamp(max(jet * 1.35 + (n1 - 0.45) * 0.85 * xEnv, blossom * 1.25), 0.0, 1.0);
    float temp = clamp(dens * (0.95 - x * 0.32) + blossom * 0.18, 0.0, 1.0);
    float a = smoothstep(0.08, 0.34, dens);
    // Soft ember halo tightly hugging the flame (never fills the quad rectangle)
    float halo = smoothstep(0.01, 0.14, dens) * (1.0 - a) * 0.42;
    vec4 o = behind(vec4(fireRamp(temp), a), vec3(0.45, 0.08, 0.02), halo);
    // Flying sparks around the stream
    vec2 sg = vec2(x * 12.0 - uTime * 6.0, p.y * 8.0) + seed;
    vec2 sc = floor(sg);
    float sp = (1.0 - smoothstep(0.05, 0.14, length(fract(sg) - vec2(h21(sc), h21(sc + 3.0)) * 0.6 - 0.2))) * step(0.84, h21(sc + 7.0)) * xEnv * smoothstep(0.78, 0.25, abs(p.y));
    return over(o, vec3(1.0, 0.88, 0.35), sp);
  }

  vec4 kBolt(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    float tick = floor(uTime * 20.0);
    float strike = smoothstep(0.0, 0.1, prog) * (1.0 - smoothstep(0.55, 1.0, prog));
    float flick = 0.7 + 0.3 * h11(tick);
    float glow = 0.0;
    float core = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float off = (fbm(vec2(p.y * 5.0 + tick * 1.3 + fi * 7.0, seed + fi)) - 0.5) * (0.5 + 0.3 * fi);
      float bend = fi == 0.0 ? 0.0 : (fi == 1.0 ? 0.55 : -0.5) * (p.y - 0.1 + fi * 0.05);
      float act = fi == 0.0 ? 1.0 : step(p.y, 0.2 - fi * 0.15) * 0.8;
      float dist = abs(p.x - off - bend);
      glow += exp(-dist * dist * 70.0) * act;
      core += exp(-dist * dist * 2600.0) * act;
    }
    float pool = exp(-dot(p - vec2(0.0, -0.85), vec2(1.0, 3.0) * (p - vec2(0.0, -0.85))) * 9.0);
    float t = clamp(core + glow * 0.35 + pool * 0.5, 0.0, 1.0);
    vec4 o = vec4(colorRamp(t, base), clamp(core + glow * 0.7 + pool * 0.7, 0.0, 1.0) * strike * flick);
    return behind(o, base * 0.25, clamp(glow * 0.4, 0.0, 1.0) * strike);
  }

  vec4 kFrost(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    float grow = smoothstep(0.0, 0.45, prog);
    vec3 col = vec3(0.0);
    float al = 0.0;
    float mist = fbm(p * vec2(2.5, 3.5) + vec2(uTime * 0.2, 0.0)) * smoothstep(0.1, -0.5, p.y) * smoothstep(-0.96, -0.65, p.y) * smoothstep(0.92, 0.25, abs(p.x)) * 0.5 * grow;
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float ang = 1.5708 + (fi - 3.0) * 0.28 + (h11(fi + seed) - 0.5) * 0.18;
      float L = (0.45 + 0.48 * h11(fi * 3.0 + seed)) * grow * (1.0 - abs(fi - 3.0) * 0.1);
      vec2 b0 = vec2((fi - 3.0) * 0.11, -0.62);
      vec2 dir = vec2(cos(ang), sin(ang));
      vec2 nrm = vec2(-dir.y, dir.x);
      vec2 q = p - b0;
      float along = dot(q, dir);
      float side = dot(q, nrm);
      float wd = 0.11 * (1.0 - along / max(L, 0.001));
      float inside = step(0.0, along) * step(along, L) * step(abs(side), wd);
      float facet = side / max(wd, 0.001);
      vec3 c = mix(vec3(0.12, 0.5, 0.88), vec3(0.78, 0.96, 1.0), clamp(0.5 - facet * 0.5 + 0.2 * (h11(fi) - 0.5), 0.0, 1.0));
      c = mix(c, vec3(1.0), 1.0 - smoothstep(0.0, 0.2, abs(abs(facet) - 1.0)) + (1.0 - smoothstep(0.0, 0.08, abs(facet))) * 0.6);
      c = mix(c, vec3(1.0), smoothstep(0.85, 1.0, along / max(L, 0.001)) * 0.8);
      col = mix(col, c, inside);
      al = max(al, inside * 0.93);
    }
    vec4 o = vec4(col, al);
    o = over(o, vec3(0.85, 0.96, 1.0), mist);
    return behind(o, vec3(0.04, 0.2, 0.42), mist * 0.28);
  }

  vec4 kGrassy(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    float grow = smoothstep(0.0, 0.9, prog);
    float N = 22.0;
    float dMax = 0.0;
    float flower = 0.0;
    for (int L = 0; L < 2; L++) {
      float u = (p.x * 0.5 + 0.5) * N + float(L) * 0.5 + 0.5;
      float id = floor(u);
      float f = fract(u) - 0.5;
      float hh = h11(id + seed + float(L) * 31.0);
      float hgt = (0.2 + 0.62 * hh) * grow;
      float y = p.y + 1.0;
      float sway = sin(uTime * 2.0 + id * 1.7) * 0.5 * y;
      float wb = 0.46 * (1.0 - y / max(hgt, 0.0001));
      float d = (0.46 + (wb - abs(f - sway)) * 3.2) * step(0.0, y) * step(y, hgt);
      dMax = max(dMax, d);
      vec2 tip = vec2(((id - float(L) * 0.5 - 0.5 + 0.5) / N * 2.0 - 1.0) + sway * 2.0 / N, hgt - 1.0);
      flower = max(flower, step(0.62, hh) * (1.0 - smoothstep(0.035, 0.075, length((p - tip) * vec2(1.0, 1.4)))));
    }
    vec4 o = paint(dMax, smoothstep(0.7, 1.0, dMax) * 0.3, base, vec3(0.78, 1.0, 0.45), vec3(0.05, 0.26, 0.1));
    o = over(o, vec3(1.0, 0.45, 0.78), flower);
    vec2 g = p * vec2(10.0, 6.0) + vec2(0.0, uTime * 0.8);
    vec2 cell = floor(g);
    vec2 jit = vec2(h21(cell + seed), h21(cell + seed + 4.0)) * 0.6 + 0.2;
    float fly = (1.0 - smoothstep(0.03, 0.09, length(fract(g) - jit))) * step(0.86, h21(cell + seed + 9.0)) * (0.6 + 0.4 * sin(uTime * 5.0 + cell.x));
    o = over(o, vec3(1.0, 0.98, 0.55), fly * grow);
    return behind(o, base, (1.0 - smoothstep(-1.0, -0.2, p.y)) * 0.3 * grow);
  }

  vec4 kTrick(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    float grow = smoothstep(0.0, 0.4, prog);
    float lines = 0.0;
    for (int i = 0; i < 7; i++) {
      float s = fract(float(i) / 7.0 + uTime * 0.18);
      float sc = mix(1.08, 0.1, s);
      float m = max(abs(p.x) / sc, abs(p.y) / (sc * 0.7));
      lines = max(lines, (1.0 - smoothstep(0.0, 0.035 / sc, abs(m - 1.0))) * sin(s * 3.14159));
    }
    float r = length(p);
    float diag = (1.0 - smoothstep(0.0, 0.02, abs(abs(p.y) - abs(p.x) * 0.7))) * smoothstep(0.12, 0.3, r) * 0.7;
    float ring = 1.0 - smoothstep(0.0, 0.028, abs(r - 0.36));
    float ticks = step(0.5, fract(atan(p.y, p.x) * 12.0 / 6.2831853)) * (1.0 - smoothstep(0.0, 0.05, abs(r - 0.42)));
    float hands = 0.0;
    for (int i = 0; i < 2; i++) {
      vec2 q = rot2(-uTime * (i == 0 ? 2.6 : 0.4)) * p;
      hands = max(hands, (1.0 - smoothstep(0.0, 0.03, abs(q.x))) * step(0.0, q.y) * step(q.y, i == 0 ? 0.34 : 0.22));
    }
    float d = max(max(lines * 0.95, diag), max(max(ring, ticks), hands)) * grow;
    vec4 o = paint(d, max(ring, hands), base, vec3(1.0, 0.92, 1.0), vec3(0.1, 0.03, 0.26));
    return behind(o, vec3(0.1, 0.04, 0.24), 0.26 * grow * smoothstep(1.5, 0.3, r));
  }

  vec4 kStat(vec2 p, float prog, float pw, vec3 base, vec3 hot, vec3 ink) {
    float dir = pw >= 0.0 ? 1.0 : -1.0;
    float n = min(3.0, abs(pw));
    vec2 q = vec2(p.x, p.y * dir);
    float d = 0.0;
    float core = 0.0;
    for (int i = 0; i < 3; i++) {
      if (float(i) >= n) break;
      float ph = fract(prog * 1.1 - float(i) * 0.24);
      float yc = mix(-0.75, 0.55, ph);
      float dist = abs(q.y - (yc - abs(q.x) * 0.7 + 0.28));
      float ch = (1.0 - smoothstep(0.07, 0.15, dist)) * (1.0 - smoothstep(0.58, 0.66, abs(q.x))) * sin(ph * 3.14159);
      d = max(d, ch);
      core = max(core, ch * (1.0 - smoothstep(0.0, 0.07, dist)));
    }
    float rr = length(p);
    float pulse = (1.0 - smoothstep(0.0, 0.035, abs(rr - mix(0.25, 0.95, fract(prog * 1.1))))) * 0.8;
    vec4 o = paint(max(d, pulse), core, base, vec3(1.0), ink);
    return behind(o, base, (1.0 - smoothstep(0.0, 0.95, rr)) * 0.3);
  }

  vec4 kRain(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    float grow = smoothstep(0.0, 0.5, prog);
    vec2 g = vec2(p.x * 22.0 + p.y * 4.0, p.y * 2.0 - uTime * 3.2);
    float id = floor(g.x);
    float f = fract(g.x) - 0.5;
    float yy = fract(g.y * 0.5 + h11(id + seed));
    float streak = (1.0 - smoothstep(0.0, 0.1, abs(f))) * (1.0 - smoothstep(0.0, 0.32, yy)) * step(0.5, h11(id * 3.1 + seed));
    vec2 rc = vec2(fract(p.x * 6.0) - 0.5, (p.y + 0.8) * 3.0);
    float cellId = floor(p.x * 6.0);
    float ph = fract(uTime * 0.9 + h11(cellId + seed));
    float ripple = (1.0 - smoothstep(0.0, 0.035, abs(length(rc) - ph * 0.45))) * (1.0 - ph) * step(p.y, -0.45);
    vec4 o = paint(max(streak * 0.95, ripple * 0.9), streak, base, vec3(1.0), vec3(0.06, 0.16, 0.34));
    o.a *= grow;
    return behind(o, vec3(0.28, 0.35, 0.46), 0.38 * smoothstep(0.35, 1.0, p.y) * grow);
  }

  vec4 kStatus(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    vec2 q = p * vec2(1.0, 1.2);
    float r = length(q);
    float R = 0.72 * smoothstep(0.0, 0.3, prog);
    float ring = (1.0 - smoothstep(0.0, 0.06, abs(r - R))) * 0.85;
    float orbs = 0.0;
    for (int i = 0; i < 3; i++) {
      float aa = uTime * 2.2 + float(i) * 2.0944;
      orbs = max(orbs, 1.0 - smoothstep(0.07, 0.14, length(q - vec2(cos(aa), sin(aa)) * R)));
    }
    vec4 o = paint(max(ring, orbs), orbs, base, vec3(1.0), ink);
    return behind(o, base, (1.0 - smoothstep(0.0, max(R, 0.01), r)) * 0.18);
  }


  vec4 kGust(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    float x = p.x * 0.5 + 0.5;
    float head = smoothstep(0.0, 0.72, prog) * 0.92;
    float tail = smoothstep(0.55, 0.98, prog) * 0.76;
    float env = smoothstep(head + 0.1, head - 0.22, x) * smoothstep(tail, tail + 0.18, x) * smoothstep(0.0, 0.12, x) * smoothstep(0.98, 0.76, x);
    float streaks = 0.0; float core = 0.0;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float yc = (fi - 2.0) * 0.24 * (0.4 + x * 0.55) + sin(x * 7.5 - uTime * 8.0 + fi * 1.9 + seed) * 0.11;
      float dist = abs(p.y - yc);
      float w = 0.05 + 0.04 * sin(x * 3.14159);
      float s0 = exp(-pow(dist / w, 2.0)) * env;
      streaks += s0 * 0.75;
      core = max(core, exp(-pow(dist / (w * 0.45), 2.0)) * env);
    }
    float mist = fbm(vec2(x * 4.5 - uTime * 5.0, p.y * 3.0) + seed) * smoothstep(0.76, 0.1, abs(p.y)) * env * 0.45;
    float t = clamp(core + streaks * 0.5 + mist * 0.4, 0.0, 1.0);
    return vec4(colorRamp(t, base), clamp(streaks + mist, 0.0, 0.95));
  }

  vec4 kLeaf(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    float env = smoothstep(0.0, 0.2, prog) * (1.0 - smoothstep(0.7, 1.0, prog));
    vec2 g = vec2(p.x * 4.5 + sin(p.y * 3.0 + uTime) * 0.4 - uTime * 2.2, p.y * 4.0 + uTime * 0.6);
    vec2 cell = floor(g);
    float h = h21(cell + seed);
    vec2 f = fract(g) - 0.5;
    float ang = h * 6.28 + uTime * (1.0 + h * 2.0);
    f = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * f;
    float body = (0.2 * (1.0 - abs(f.x) / 0.42)) - abs(f.y);
    float on = step(0.35, h21(cell + 2.0 + seed)) * step(abs(f.x), 0.42);
    float d = clamp(0.46 + body * 9.0, 0.0, 1.0) * on * env;
    float vein = (1.0 - smoothstep(0.0, 0.015, abs(f.y))) * on * 0.6;
    vec4 o = paint(d, vein + smoothstep(0.8, 1.0, d) * 0.2, mix(base, vec3(0.2, 0.62, 0.22), h), vec3(0.8, 1.0, 0.45), vec3(0.03, 0.2, 0.06));
    o.a *= smoothstep(1.0, 0.45, length(p));
    return o;
  }

  vec4 kVenom(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    float grow = smoothstep(0.0, 0.3, prog);
    vec2 w = vec2(uTime * 0.5, -uTime * 0.7);
    float n = fbm(p * 3.0 + w + seed) + 0.5 * fbm(p * 6.0 - w);
    float r = length(p);
    float d = 0.56 * grow - r + (n - 0.68) * 0.46;
    float body = smoothstep(0.0, 0.18, d) * smoothstep(0.95, 0.75, r);
    vec3 col = mix(vec3(0.25, 0.03, 0.38), mix(base, vec3(0.7, 0.25, 0.9), 0.4), smoothstep(0.0, 0.8, n));
    col = mix(col, vec3(0.5, 0.9, 0.28), (1.0 - smoothstep(0.0, 0.22, d)) * 0.7);
    vec2 bp = p * 5.2 + vec2(0.0, -uTime * 1.5);
    vec2 cell = floor(bp);
    vec2 f = fract(bp) - vec2(h21(cell + seed), h21(cell + 4.0 + seed)) * 0.5 - 0.25;
    float rad = 0.15 + 0.06 * h21(cell + 5.0);
    float on = step(0.55, h21(cell + 9.0)) * step(0.08, body);
    float bd = length(f);
    float fill = (1.0 - smoothstep(rad - 0.02, rad, bd)) * on;
    float rimB = (1.0 - smoothstep(0.0, 0.03, abs(bd - rad))) * on;
    float hi = (1.0 - smoothstep(0.0, 0.04, length(f - vec2(-rad * 0.4, rad * 0.4)))) * on;
    col = mix(col, vec3(0.5, 0.85, 0.4), fill * 0.45);
    col = mix(col, vec3(0.1, 0.0, 0.18), rimB * 0.8);
    col = mix(col, vec3(1.0), hi);
    return vec4(col, max(body * 0.93, max(rimB * 0.9, hi)));
  }

  vec4 kRock(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    vec4 o = vec4(0.0);
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float cx = (h11(fi + seed) - 0.5) * 1.15;
      float land = -0.38 + h11(fi * 3.0 + seed) * 0.52;
      float tt = clamp(prog * 1.6 - fi * 0.08, 0.0, 1.0);
      float cy = mix(0.95, land, tt * tt);
      vec2 q = p - vec2(cx, cy);
      float a = atan(q.y, q.x);
      float rad = (0.14 + 0.06 * h11(fi * 7.0 + seed)) * (0.82 + 0.28 * vnoise(vec2(a * 2.0 + fi * 5.0, fi)));
      float m = (1.0 - smoothstep(-0.01, 0.02, length(q) - rad)) * smoothstep(0.0, 0.12, tt);
      float lit = dot(normalize(q + 0.0001), vec2(-0.6, 0.8)) * 0.5 + 0.5;
      float tex = fbm(q * 14.0 + fi);
      vec3 col = mix(vec3(0.2, 0.15, 0.1), base * 1.1, clamp(0.35 + 0.5 * lit + (tex - 0.5) * 0.8, 0.0, 1.0));
      col *= mix(0.55, 1.0, smoothstep(rad, rad * 0.5, length(q)));
      o = over(o, col, m);
    }
    float dust = fbm(p * 3.2 + vec2(0.0, -uTime * 0.6)) * smoothstep(0.4, 0.9, prog) * smoothstep(0.15, -0.55, p.y) * smoothstep(-0.92, -0.62, p.y) * smoothstep(0.9, 0.25, abs(p.x)) * 0.45;
    return behind(o, vec3(0.62, 0.52, 0.4), dust);
  }

  vec4 kSlash(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    // Glowing energy blade arcs strictly inside r < 0.84 (no box clipping, no heavy cartoon ink)
    float glow = 0.0; float core = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float t0 = fi * 0.15;
      float k = smoothstep(t0, t0 + 0.2, prog) * (1.0 - smoothstep(t0 + 0.42, t0 + 0.78, prog));
      float ang = -0.65 + fi * 0.62 + seed * 0.1;
      vec2 q = rot2(ang) * p;
      float r1 = length(q - vec2(0.0, -0.22));
      float r2 = length(q - vec2(0.0, -0.4));
      float crescent = smoothstep(0.66, 0.52, r1) * smoothstep(0.44, 0.54, r2);
      float sweep = smoothstep(0.85, -0.85, q.x * 1.6 - (prog - t0) * 3.8 + 1.0);
      float blade = crescent * sweep * k;
      float edge = exp(-pow((r1 - 0.58) * 26.0, 2.0)) * smoothstep(0.48, 0.58, r2) * sweep * k;
      glow = max(glow, blade * 0.92);
      core = max(core, edge * 1.2 + blade * 0.45);
    }
    vec4 o = vec4(colorRamp(clamp(core, 0.0, 1.0), base), clamp(glow + core * 0.6, 0.0, 1.0));
    return behind(o, base * 0.3, glow * 0.4);
  }

  vec4 kSparkle(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    float env = smoothstep(0.0, 0.2, prog) * (1.0 - smoothstep(0.72, 1.0, prog));
    float glow = 0.0; float core = 0.0;
    for (int i = 0; i < 9; i++) {
      float fi = float(i);
      float a = fi * 2.399 + seed;
      float rad = 0.14 + 0.54 * h11(fi * 3.0 + seed);
      vec2 c = vec2(cos(a), sin(a)) * rad * smoothstep(0.0, 0.4, prog);
      float tw = 0.5 + 0.5 * sin(uTime * 7.0 + fi * 2.0);
      float sz = (0.08 + 0.08 * h11(fi + seed)) * (0.55 + tw * 0.7);
      vec2 q = abs(p - c);
      float star = exp(-(pow(q.x, 0.65) + pow(q.y, 0.65)) / max(sz * 0.45, 0.01));
      float halo = exp(-dot(q, q) / max(sz * sz * 1.6, 0.002));
      glow += (star * 0.9 + halo * 0.45);
      core = max(core, star);
    }
    float r = length(p);
    float ring = exp(-pow((r - mix(0.1, 0.78, prog)) * 18.0, 2.0)) * (1.0 - prog);
    float t = clamp(core + ring * 0.6 + glow * 0.25, 0.0, 1.0);
    vec4 o = vec4(colorRamp(t, base), clamp((glow + ring) * env + ring * (1.0 - prog), 0.0, 1.0));
    return behind(o, base * 0.5, smoothstep(0.78, 0.1, r) * 0.22 * env);
  }

  vec4 kDragon(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    // Turbulent draconic plasma vortex: spiraling fbm energy streams into a blazing indigo-gold core
    float r = length(p);
    float a = atan(p.y, p.x);
    float grow = smoothstep(0.0, 0.3, prog);
    float R = 0.82 * grow;
    float swirl = a + (1.0 - r) * 4.5 - uTime * 3.6;
    float n1 = fbm(vec2(cos(swirl) * 2.2 + r * 3.0, sin(swirl) * 2.2 - uTime * 1.5) + seed);
    float n2 = fbm(vec2(a * 2.5 + r * 6.0 - uTime * 4.0, r * 4.0) + seed + 5.0);
    float shell = smoothstep(R, R * 0.2, r) * smoothstep(0.28, 0.78, n1 * 0.7 + n2 * 0.5);
    float core = exp(-r * r * 14.0) * grow * (0.85 + 0.15 * sin(uTime * 10.0));
    float arc = exp(-pow((r - R * 0.75 + (n2 - 0.5) * 0.16) * 22.0, 2.0)) * grow * 0.75;
    float heat = clamp(core * 1.2 + shell * 0.85 + arc * 0.8, 0.0, 1.0);
    vec3 col = mix(vec3(0.08, 0.04, 0.32), base, smoothstep(0.05, 0.4, heat));
    col = mix(col, vec3(1.0, 0.78, 0.35), smoothstep(0.5, 0.85, heat));
    col = mix(col, vec3(1.0, 0.98, 0.9), smoothstep(0.85, 1.0, heat));
    float al = clamp(core + shell * 1.1 + arc, 0.0, 1.0) * smoothstep(0.95, 0.74, r);
    return vec4(col, al);
  }


  vec4 kInferno(vec2 p, float prog, float seed, vec3 base, vec3 hot, vec3 ink) {
    // Roaring upward fire eruption / heat vortex around a Pokémon: wide ember base, twisting licking tongues, tapering cleanly to sparks (never touches quad edge)
    float grow = smoothstep(0.0, 0.22, prog) * (1.0 - smoothstep(0.76, 1.0, prog));
    float yNorm = clamp((p.y + 0.78) / 1.56, 0.0, 1.0); // 0 at base (-0.78) .. 1 at top (+0.78)
    float swirl = sin(yNorm * 7.0 - uTime * 8.0 + seed) * 0.13 * (0.3 + yNorm);
    vec2 q = vec2((p.x - swirl) * 3.8, yNorm * 3.2 - uTime * 3.8) + seed * 0.4;
    float n1 = fbm(q + fbm(q * 1.8 - vec2(0.0, uTime * 2.4)) * 1.2);
    float n2 = fbm(q * 2.6 - vec2(0.0, uTime * 5.0));
    float halfW = mix(0.58, 0.12, pow(yNorm, 0.85)) * grow;
    float body = (1.0 - abs(p.x - swirl) / max(halfW, 0.04)) * smoothstep(0.0, 0.16, yNorm) * smoothstep(1.0, 0.65, yNorm);
    float mask = smoothstep(-0.12, 0.32, body) * smoothstep(0.0, 0.12, yNorm) * smoothstep(1.0, 0.72, yNorm);
    float flame = clamp(body * 1.25 + (n1 - 0.48) * 0.95 * mask, 0.0, 1.0) * mask * smoothstep(0.9, 0.65, abs(p.x));
    // Glowing ember ring at the base on the ground
    vec2 bq = (p - vec2(0.0, -0.52)) * vec2(1.15, 2.8);
    float baseRing = exp(-pow((length(bq) - 0.56 * grow) * 10.0, 2.0)) * grow * 0.85;
    float baseGlow = exp(-dot(bq, bq) * 3.8) * grow * 0.65;
    float dens = clamp(max(flame, max(baseRing, baseGlow)), 0.0, 1.0);
    float temp = clamp(dens * (0.88 - yNorm * 0.36) + baseGlow * 0.18 + (n2 - 0.5) * 0.2, 0.0, 1.0);
    float a = smoothstep(0.08, 0.36, dens) * 0.92;
    float halo = smoothstep(0.01, 0.12, dens) * (1.0 - a) * 0.36;
    vec4 o = behind(vec4(fireRamp(temp), a), vec3(0.45, 0.06, 0.02), halo);
    // Rising bright ember sparks
    vec2 sg = vec2(p.x * 8.0 + sin(uTime * 2.0 + p.y * 4.0) * 0.4, p.y * 7.0 - uTime * 4.2) + seed;
    vec2 sc = floor(sg);
    float sp = (1.0 - smoothstep(0.05, 0.13, length(fract(sg) - vec2(h21(sc), h21(sc + 3.0)) * 0.6 - 0.2))) * step(0.84, h21(sc + 7.0)) * smoothstep(0.85, 0.2, length(p)) * grow;
    return over(o, vec3(1.0, 0.9, 0.4), sp);
  }

  void main() {
    vec2 p = vLocal * 2.0;
    float k = vExtra.x;
    float prog = vExtra.y;
    float pw = vExtra.z;
    float seed = vExtra.w;
    vec3 base = vColor.rgb;
    vec3 hot = mix(base, vec3(1.0), 0.78);
    vec3 ink = base * 0.16;
    vec4 o = vec4(0.0);
    if (k < 0.5) o = kTidal(p, prog, seed, base, hot, ink);
    else if (k < 1.5) o = kFissure(p, prog, seed, base, hot, ink);
    else if (k < 2.5) o = kPsychic(p, prog, seed, base, hot, ink);
    else if (k < 3.5) o = kShadow(p, prog, seed, base, hot, ink);
    else if (k < 4.5) o = kBarrage(p, prog, seed, base, hot, ink);
    else if (k < 5.5) o = kFlame(p, prog, seed, base, hot, ink);
    else if (k < 6.5) o = kBolt(p, prog, seed, base, hot, ink);
    else if (k < 7.5) o = kFrost(p, prog, seed, base, hot, ink);
    else if (k < 8.5) o = kGrassy(p, prog, seed, base, hot, ink);
    else if (k < 9.5) o = kTrick(p, prog, seed, base, hot, ink);
    else if (k < 10.5) o = kStat(p, prog, pw, base, hot, ink);
    else if (k < 11.5) o = kRain(p, prog, seed, base, hot, ink);
    else if (k < 12.5) o = kStatus(p, prog, seed, base, hot, ink);
    else if (k < 13.5) o = kGust(p, prog, seed, base, hot, ink);
    else if (k < 14.5) o = kLeaf(p, prog, seed, base, hot, ink);
    else if (k < 15.5) o = kVenom(p, prog, seed, base, hot, ink);
    else if (k < 16.5) o = kRock(p, prog, seed, base, hot, ink);
    else if (k < 17.5) o = kSlash(p, prog, seed, base, hot, ink);
    else if (k < 18.5) o = kSparkle(p, prog, seed, base, hot, ink);
    else if (k < 19.5) o = kDragon(p, prog, seed, base, hot, ink);
    else o = kInferno(p, prog, seed, base, hot, ink);
    // Guarantee non-tiling set-pieces never hit a sharp rectangular quad boundary
    if (k < 7.5 || (k > 9.5 && k < 10.5) || k > 11.5) {
      o.a *= smoothstep(1.0, 0.88, max(abs(p.x), abs(p.y)));
    }
    float fade = prog > 1.5 ? 1.0 : 1.0 - smoothstep(0.86, 1.0, prog);
    o.a *= vColor.a * fade;
    if (o.a <= 0.01) discard;
    gl_FragColor = vec4(o.rgb, o.a);
  }
`
const FULL_UV = { u0: 0, v0: 0, u1: 1, v1: 1 }
const CAP = 64

/** Procedural set-piece primitive: one instanced quad per job, shader chosen by `params.kind`. */
export function createVfx(THREE, stage) {
  const make = (scene) => createQuadPool(THREE, scene, CAP, FRAG, { uniforms: { uTime: { value: 0 } }, blending: THREE.NormalBlending })
  const pools = { under: make(stage.scenes.under), over: make(stage.scenes.over) }

  return {
    draw(jobs, clocks, { layer = 'over', size = stage.size } = {}) {
      const pool = pools[layer]
      if (!pool) return
      if (pool.mesh.material.uniforms?.uTime) pool.mesh.material.uniforms.uTime.value = clocks?.wall ?? 0
      let n = 0
      for (const job of jobs) {
        const p = job.params ?? {}
        const kind = VFX_KINDS[p.kind]
        if (kind === undefined || n >= CAP) continue
        // finished jobs fade out; endless loops report 2 so the shader keeps them fully grown
        const prog = Number.isFinite(job.t1) ? jobProgress(job, clocks) : 2
        let c, w, h, rot = p.rot ?? 0
        if (p.line && p.from && p.to) {
          const a = toWorld(p.from, size), b = toWorld(p.to, size)
          c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
          w = Math.hypot(b.x - a.x, b.y - a.y) + (p.pad ?? 0)
          h = p.h ?? 120
          rot = Math.atan2(b.y - a.y, b.x - a.x)
        } else if (p.travel && p.from && p.to) {
          // set-piece rides from caster to target (eased), e.g. a Shadow Ball orb
          const a = toWorld(p.from, size), b = toWorld(p.to, size)
          const e = Math.min(1, prog) ** 0.8
          c = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e }
          w = p.w ?? 120
          h = p.h ?? w
        } else {
          c = toWorld(p.at ?? p.to ?? p.from, size)
          w = p.w ?? 160
          h = p.h ?? w
        }
        pool.write(n++, c.x, c.y, w, h, rot, FULL_UV, [...hexRgb(p.color, [1, 0.6, 0.2]), p.alpha ?? 1], [kind, prog, p.power ?? 1, p.seed ?? 1])
      }
      pool.commit(n)
    },
    dispose() { pools.under.dispose(); pools.over.dispose() },
  }
}

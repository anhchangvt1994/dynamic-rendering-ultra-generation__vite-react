import { hexRgb, jobProgress, toWorld } from './common.mjs'

/** Status shaders that read the Pokémon's own sprite alpha, so fire, ice, lightning and venom hug its real silhouette. */
export const BODY_KINDS = { burn: 0, freeze: 1, paralysis: 2, poison: 3, toxic: 4, sleep: 5 }

const EXPAND = 2.0 // quad is this many sprite-boxes wide so flames and crystals can leave the silhouette
const LIFT = 0.24 // quad centre sits this many boxes above the sprite centre (room for rising flames/vapour)
const SLOTS = 8

const VERT = `
  uniform vec2 uPos;
  uniform vec2 uScale;
  varying vec2 vLocal;
  void main() {
    vLocal = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(uPos + position.xy * uScale, 0.0, 1.0);
  }
`

const FRAG = `
  precision highp float;
  uniform sampler2D uTex;
  uniform float uKind;
  uniform float uProg;
  uniform float uTime;
  uniform float uAspect;
  uniform float uFlip;
  uniform float uSeed;
  uniform vec3 uColor;
  uniform float uAlpha;
  varying vec2 vLocal;

  float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { v += a * vn(p); p = p * 2.02 + 11.0; a *= 0.5; } return v; }

  // sprite alpha at a point of the sprite box (0..1), honouring object-fit: contain and horizontal flip
  float A(vec2 uv) {
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
    vec2 q = uv;
    if (uFlip > 0.5) q.x = 1.0 - q.x;
    if (uAspect > 1.0) q.y = (q.y - 0.5) * uAspect + 0.5; else q.x = (q.x - 0.5) / uAspect + 0.5;
    if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return 0.0;
    return texture2D(uTex, q).a;
  }
  float dil(vec2 uv, float r) {
    float m = A(uv);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      vec2 d = vec2(cos(a), sin(a));
      m = max(m, A(uv + d * r));
      m = max(m, A(uv + d * r * 0.5));
    }
    return m;
  }
  float ero(vec2 uv, float r) {
    float m = A(uv);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      m = min(m, A(uv + vec2(cos(a), sin(a)) * r));
    }
    return m;
  }

  // ---- fire: tongues of flame roar up from every edge of the body and wrap it
  vec4 burn(vec2 uv, float t, float a, float prog) {
    // smooth heat field: noise-wobbled upward gather, averaged (no stair-steps)
    float acc = 0.0; float wsum = 0.0;
    for (int i = 0; i < 14; i++) {
      float k = float(i) / 13.0;
      float wob = (vn(vec2(uv.y * 5.0 + k * 3.0, t * 1.5 + float(i))) - 0.5) * 0.09 * k;
      float w = 1.0 - k * 0.75;
      acc += A(uv - vec2(wob, k * 0.5)) * w;
      wsum += w;
    }
    float up = acc / wsum * 1.9;
    float side = dil(uv, 0.1);
    float field = clamp(max(up, side), 0.0, 1.0) * prog;
    vec2 q = uv * vec2(5.0, 3.0) - vec2(0.0, t * 3.4);
    float n = fbm(q + fbm(q * 1.6 + t * 0.6) * 1.4);
    float lick = a * smoothstep(0.75, 0.15, uv.y + (n - 0.5) * 0.5 - 0.0) * 0.55 * prog;
    float f = clamp(max(field * 1.6 - n * 0.8, lick * 1.1 - n * 0.15), 0.0, 1.0);
    float outside = 1.0 - a;
    vec3 c = mix(vec3(0.5, 0.03, 0.02), vec3(0.95, 0.2, 0.02), smoothstep(0.04, 0.3, f));
    c = mix(c, vec3(1.0, 0.55, 0.06), smoothstep(0.3, 0.55, f));
    c = mix(c, vec3(1.0, 0.86, 0.3), smoothstep(0.62, 0.9, f) * outside);
    float flame = smoothstep(0.03, 0.18, f) * mix(0.5, 0.98, outside);
    // heat-lit body: sprite itself glows ember red-orange with a rolling shimmer
    float glow = a * (0.3 + 0.14 * sin(t * 9.0 + uv.y * 7.0)) * prog;
    float al = max(flame, glow);
    c = mix(vec3(1.0, 0.3, 0.05), c, step(0.001, flame));
    // sparks
    vec2 g = uv * vec2(9.0, 7.0) - vec2(0.0, t * 3.0);
    vec2 cell = floor(g);
    float sp = (1.0 - smoothstep(0.05, 0.12, length(fract(g) - vec2(h21(cell), h21(cell + 3.0))))) * step(0.9, h21(cell + 7.0)) * step(0.15, field);
    c = mix(c, vec3(1.0, 0.9, 0.4), sp);
    al = max(al, sp);
    return vec4(c, al);
  }

  // ---- ice: the Pokémon is sealed in a glassy, faceted block of frozen blue amber
  vec4 freeze(vec2 uv, float t, float a, float prog) {
    float r = 0.07 + 0.035 * vn(uv * 11.0);
    float shell = max(a, dil(uv, r));
    // grows upward from the feet
    float reveal = smoothstep(0.0, 0.12, prog * 1.25 - (1.0 - uv.y) * 1.0 + 0.0);
    shell *= clamp(reveal + step(1.5, prog), 0.0, 1.0);
    float inner = ero(uv, 0.06);
    float edge = clamp(shell - inner, 0.0, 1.0);
    float rim = clamp(shell - ero(uv, 0.012), 0.0, 1.0);
    // worley facets
    vec2 g = uv * 7.0;
    vec2 ip = floor(g); vec2 fp = fract(g);
    float d1 = 9.0; float d2 = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 pt = o + vec2(h21(ip + o + uSeed), h21(ip + o + 5.0 + uSeed));
      float d = length(fp - pt);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    float crack = 1.0 - smoothstep(0.0, 0.07, d2 - d1);
    vec3 deep = vec3(0.04, 0.34, 0.78);
    vec3 light = vec3(0.66, 0.93, 1.0);
    vec3 col = mix(deep, light, clamp(uv.y * 0.9 + 0.25 * vn(uv * 6.0) + edge * 0.5, 0.0, 1.0));
    col = mix(col, vec3(1.0), crack * 0.45 * shell);
    float band = uv.x + uv.y * 0.7 - fract(t * 0.2) * 2.4;
    float glint = (1.0 - smoothstep(0.0, 0.05, abs(band))) * 0.8 + (1.0 - smoothstep(0.0, 0.02, abs(band - 0.12))) * 0.6;
    col = mix(col, vec3(1.0), clamp(glint, 0.0, 1.0) * shell);
    col = mix(col, vec3(1.0), rim * 0.85);
    float body = shell * (0.78 + 0.14 * crack) + edge * 0.3 + rim * 0.4;
    // frost spikes on the top rim
    float ink = clamp(dil(uv, r + 0.03) - shell, 0.0, 1.0) * 0.85;
    vec3 o = mix(vec3(0.03, 0.18, 0.4), col, step(0.02, body));
    float al = max(body, ink);
    return vec4(o, clamp(al, 0.0, 0.96));
  }

  // ---- paralysis: live arcs crawl over the body in jittering bursts, whole sprite strobes yellow-white
  vec4 paralysis(vec2 uv, float t, float a, float prog) {
    float tick = floor(t * 12.0);
    float zone = dil(uv, 0.18);
    float edge = clamp(dil(uv, 0.06) - ero(uv, 0.05), 0.0, 1.0);
    float n = vn(uv * 15.0 + tick * 3.7);
    float arcs = (1.0 - smoothstep(0.0, 0.1, abs(n - 0.5))) * zone;
    float n2 = vn(uv * 26.0 - tick * 5.1);
    arcs = max(arcs, (1.0 - smoothstep(0.0, 0.07, abs(n2 - 0.5))) * dil(uv, 0.08));
    // two long jagged bolts racing across the body
    float bolt = 0.0;
    for (int i = 0; i < 2; i++) {
      float fi = float(i);
      float cx = 0.3 + 0.4 * h21(vec2(tick + fi * 9.0, fi));
      float x = cx + (fbm(vec2(uv.y * 7.0 + fi * 4.0, tick + fi)) - 0.5) * 0.45;
      bolt = max(bolt, (1.0 - smoothstep(0.0, 0.03, abs(uv.x - x))) * step(0.5, h21(vec2(tick, fi + 3.0))) * zone);
    }
    arcs = max(arcs, bolt);
    float strobe = step(0.78, h21(vec2(tick, 1.7)));
    float flash = a * (0.22 + 0.55 * strobe);
    float halo = (dil(uv, 0.1) - a) * (0.3 + 0.2 * strobe);
    float core = smoothstep(0.55, 1.0, arcs);
    vec3 yel = vec3(1.0, 0.86, 0.12);
    vec3 c = mix(yel, vec3(1.0, 1.0, 0.9), core);
    float ink = (1.0 - smoothstep(0.0, 0.1, abs(n - 0.5))) * zone * 0.5;
    float al = max(max(max(arcs, flash), ink), halo);
    c = mix(vec3(0.2, 0.12, 0.0), c, step(0.4, max(arcs, flash)));
    c = mix(c, vec3(1.0, 0.96, 0.6), flash);
    return vec4(c, al * prog);
  }

  // ---- poison: sickly purple pallor, black veins, venom vapour and glossy bubbles drifting off the skin
  vec4 poison(vec2 uv, float t, float a, float prog, float toxic) {
    vec3 skin = mix(vec3(0.45, 0.12, 0.62), vec3(0.3, 0.05, 0.48), toxic);
    float vein = 1.0 - smoothstep(0.0, 0.05, abs(fbm(uv * 8.0 + vec2(0.0, t * 0.15)) - 0.5));
    float tintA = a * (0.62 + 0.12 * sin(t * 3.0)) * prog;
    vec3 c = mix(skin, vec3(0.12, 0.0, 0.2), vein * 0.7);
    float al = tintA;
    // venom vapour rising off the body
    float up = 0.0;
    for (int i = 0; i < 6; i++) { float k = float(i) / 5.0; up = max(up, A(uv - vec2(0.0, k * 0.3)) * (1.0 - k * 0.6)); }
    float v = fbm(uv * vec2(4.0, 3.0) - vec2(0.0, t * 0.6));
    float vap = clamp(up * 1.3 - v * 0.6, 0.0, 1.0) * prog * (0.9 - a * 0.5);
    vec3 vc = mix(vec3(0.58, 0.2, 0.85), vec3(0.45, 0.85, 0.35), smoothstep(0.4, 0.9, v));
    c = mix(c, vc, step(al, vap * 0.6) * 0.9);
    al = max(al, vap * 0.6);
    // bubbles
    float bubble = 0.0; float hi = 0.0; float rimB = 0.0;
    for (int L = 0; L < 2; L++) {
      float sc = L == 0 ? 4.5 : 7.5;
      vec2 g = vec2(uv.x * sc, uv.y * sc * 0.9);
      float col = floor(g.x);
      float spd = 0.25 + 0.45 * h21(vec2(col, float(L) + uSeed));
      g.y -= t * spd * 3.0;
      float row = floor(g.y);
      vec2 cell = vec2(col, row);
      vec2 f = fract(g) - 0.5;
      float rad = (0.16 + 0.2 * h21(cell + 4.0)) * (L == 0 ? 1.0 : 0.65);
      f.x += (h21(cell + 8.0) - 0.5) * 0.3 + sin(t * 2.0 + h21(cell) * 6.28) * 0.12;
      float d = length(f);
      float near = dil(uv, 0.14);
      float on = step(0.55, h21(cell + 2.0)) * near;
      bubble = max(bubble, (1.0 - smoothstep(rad - 0.03, rad, d)) * on);
      rimB = max(rimB, (1.0 - smoothstep(0.0, 0.035, abs(d - rad))) * on);
      hi = max(hi, (1.0 - smoothstep(0.0, 0.05, length(f - vec2(-rad * 0.4, rad * 0.4)))) * on);
    }
    c = mix(c, vec3(0.36, 0.7, 0.34), bubble * 0.6);
    c = mix(c, vec3(0.06, 0.0, 0.14), rimB);
    c = mix(c, vec3(1.0), hi);
    al = max(al, max(bubble * 0.6, max(rimB * 0.95, hi)));
    return vec4(c, al);
  }

  // ---- sleep: body dims to a cold blue, breathes, and a glossy snot-bubble swells above the head
  vec4 sleep(vec2 uv, float t, float a, float prog) {
    float breath = 0.5 + 0.5 * sin(t * 1.6);
    float tintA = a * (0.32 + 0.12 * breath) * prog;
    vec2 bc = vec2(0.5, 0.88 + 0.02 * breath);
    float rad = (0.05 + 0.05 * breath) * prog;
    float d = length(uv - bc);
    float fill = 1.0 - smoothstep(rad - 0.01, rad, d);
    float rim = 1.0 - smoothstep(0.0, 0.012, abs(d - rad));
    float hi = 1.0 - smoothstep(0.0, 0.014, length(uv - bc - vec2(-rad * 0.4, rad * 0.4)));
    vec3 c = vec3(0.1, 0.18, 0.45);
    c = mix(c, vec3(0.65, 0.82, 1.0), fill);
    c = mix(c, vec3(0.05, 0.1, 0.3), rim);
    c = mix(c, vec3(1.0), hi);
    float al = max(tintA, max(fill * 0.45, max(rim * 0.95, hi)));
    return vec4(c, al);
  }

  void main() {
    vec2 uv = vec2(0.5 + vLocal.x * ${EXPAND.toFixed(2)}, 0.5 + vLocal.y * ${EXPAND.toFixed(2)} + ${LIFT.toFixed(2)});
    float a = A(uv);
    float prog = uProg > 1.5 ? 1.0 : smoothstep(0.0, 0.25, uProg) * (1.0 - smoothstep(0.85, 1.0, uProg));
    float growProg = uProg > 1.5 ? 2.0 : uProg;
    vec4 o;
    if (uKind < 0.5) o = burn(uv, uTime, a, prog);
    else if (uKind < 1.5) o = freeze(uv, uTime, a, uProg > 1.5 ? 2.0 : prog);
    else if (uKind < 2.5) o = paralysis(uv, uTime, a, prog);
    else if (uKind > 4.5) o = sleep(uv, uTime, a, prog);
    else o = poison(uv, uTime, a, prog, step(3.5, uKind));
    float al = o.a * uAlpha;
    if (al < 0.01) discard;
    gl_FragColor = vec4(o.rgb, al);
  }
`

/** Body-hugging status primitive: one small mesh per sprite effect, each sampling that sprite's own texture as a mask. */
export function createBody(THREE, stage) {
  const scene = stage.scenes.over
  const textures = new Map()
  const slots = []
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3))
  geo.setIndex([0, 1, 2, 0, 2, 3])
  for (let i = 0; i < SLOTS; i++) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uPos: { value: [0, 0] }, uScale: { value: [1, 1] }, uTex: { value: null }, uKind: { value: 0 }, uProg: { value: 2 },
        uTime: { value: 0 }, uAspect: { value: 1 }, uFlip: { value: 0 }, uSeed: { value: 1 }, uColor: { value: [1, 1, 1] }, uAlpha: { value: 1 },
      },
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false
    mesh.visible = false
    scene.add(mesh)
    slots.push(mesh)
  }
  let frameNo = 0
  const used = new Set()
  const textureOf = (sprite) => {
    const img = sprite.img
    const key = img.currentSrc || img.src
    let e = textures.get(img)
    if (e && e.key !== key) { e.t.dispose(); textures.delete(img); e = null }
    if (!e) {
      const t = new THREE.Texture(img)
      if (THREE.LinearFilter) { t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter }
      t.generateMipmaps = false
      t.needsUpdate = true
      e = { t, key }
      textures.set(img, e)
    } else if (frameNo % 3 === 0) e.t.needsUpdate = true // animated sprites: refresh the mask every few frames
    used.add(img)
    return e.t
  }

  return {
    draw(jobs, clocks, { layer = 'over', size = stage.size } = {}) {
      if (layer !== 'over') return
      let n = 0
      frameNo++
      used.clear()
      for (const job of jobs) {
        const p = job.params ?? {}
        const kind = BODY_KINDS[p.kind]
        const sprite = kind === undefined || n >= SLOTS ? null : stage.spriteOf?.(p.uid)
        if (!sprite?.img) continue
        const u = slots[n++].material.uniforms
        const c = toWorld({ x: sprite.x, y: sprite.y }, size)
        const w = sprite.w * EXPAND
        const h = sprite.h * EXPAND
        u.uPos.value = [c.x, c.y + LIFT * sprite.h]
        u.uScale.value = [w, h]
        u.uTex.value = textureOf(sprite)
        u.uKind.value = kind
        u.uProg.value = Number.isFinite(job.t1) ? jobProgress(job, clocks) : 2
        u.uTime.value = clocks?.wall ?? 0
        u.uAspect.value = sprite.img.naturalWidth && sprite.img.naturalHeight ? sprite.img.naturalWidth / sprite.img.naturalHeight : 1
        u.uFlip.value = sprite.flip ? 1 : 0
        u.uSeed.value = p.seed ?? 1
        u.uColor.value = hexRgb(p.color, [1, 1, 1])
        u.uAlpha.value = p.alpha ?? 1
        slots[n - 1].visible = true
      }
      for (let i = n; i < SLOTS; i++) slots[i].visible = false
      for (const [img, e] of textures) if (!used.has(img) && !img.isConnected) { e.t.dispose(); textures.delete(img) }
    },
    dispose() {
      geo.dispose()
      for (const m of slots) m.material.dispose()
      for (const e of textures.values()) e.t.dispose()
      textures.clear()
    },
  }
}

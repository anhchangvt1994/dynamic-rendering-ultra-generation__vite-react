/**
 * Custom dual-filter post-processing chain:
 * - high: 4 downsample passes + 3 upsample passes + 1 merged composite pass (bloom + shockwave + heat) = 8 passes.
 * - medium: 0 bloom passes; 1 distortion/composite pass only when shockwave or heat is active, else direct render.
 * - low: 0 post passes; renders scene directly to the output canvas.
 */
const FULL_VERT = `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`
const DOWN_FRAG = `
  uniform sampler2D uSrc;
  uniform vec2 uTexel;
  uniform float uThreshold;
  varying vec2 vUv;
  void main() {
    vec4 s = (
      texture2D(uSrc, vUv + uTexel * vec2(-1.0, -1.0)) +
      texture2D(uSrc, vUv + uTexel * vec2( 1.0, -1.0)) +
      texture2D(uSrc, vUv + uTexel * vec2(-1.0,  1.0)) +
      texture2D(uSrc, vUv + uTexel * vec2( 1.0,  1.0))
    ) * 0.25;
    float lum = dot(s.rgb, vec3(0.2126, 0.7152, 0.0722));
    float keep = uThreshold > 0.0 ? smoothstep(uThreshold, uThreshold + 0.3, lum) : 1.0;
    gl_FragColor = vec4(s.rgb * keep, s.a * keep);
  }
`
const UP_FRAG = `
  uniform sampler2D uSrc;
  uniform sampler2D uPrev;
  uniform vec2 uTexel;
  varying vec2 vUv;
  void main() {
    vec4 b = (
      texture2D(uSrc, vUv + uTexel * vec2(-1.0, 0.0)) +
      texture2D(uSrc, vUv + uTexel * vec2( 1.0, 0.0)) +
      texture2D(uSrc, vUv + uTexel * vec2(0.0, -1.0)) +
      texture2D(uSrc, vUv + uTexel * vec2(0.0,  1.0))
    ) * 0.25;
    gl_FragColor = b + texture2D(uPrev, vUv) * 0.65;
  }
`
const COMP_FRAG = `
  uniform sampler2D uScene;
  uniform sampler2D uBloom;
  uniform float uBloomStrength;
  uniform vec4 uShock;
  uniform vec4 uHeat;
  uniform vec2 uSize;
  varying vec2 vUv;
  void main() {
    vec2 uv = vUv;
    if (uShock.z > 0.0) {
      vec2 d = (uv - uShock.xy) * vec2(uSize.x / max(1.0, uSize.y), 1.0);
      float dist = length(d);
      float ring = exp(-pow((dist - uShock.z) * 18.0, 2.0)) * uShock.w;
      uv += normalize(d + vec2(1e-5)) * ring * 0.025;
    }
    if (uHeat.z > 0.0) {
      vec2 d = uv - uHeat.xy;
      float inside = 1.0 - smoothstep(0.0, uHeat.z, length(d));
      uv.x += sin(uv.y * 60.0 + uHeat.w * 12.0) * 0.004 * inside;
    }
    vec4 base = texture2D(uScene, uv);
    vec4 bloom = uBloomStrength > 0.0 ? texture2D(uBloom, uv) * uBloomStrength : vec4(0.0);
    gl_FragColor = vec4(base.rgb + bloom.rgb, clamp(base.a + bloom.a * 0.6, 0.0, 1.0));
  }
`

export function createPost(THREE, stage) {
  const renderer = stage.renderer
  const opts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false }
  const sceneRT = new THREE.WebGLRenderTarget(1, 1, opts)
  const mips = Array.from({ length: 4 }, () => new THREE.WebGLRenderTarget(1, 1, opts))
  const ups = Array.from({ length: 3 }, () => new THREE.WebGLRenderTarget(1, 1, opts))
  const quadGeo = new THREE.PlaneGeometry(2, 2)
  const makeMat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: FULL_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, transparent: false })
  const downMat = makeMat(DOWN_FRAG, { uSrc: { value: null }, uTexel: { value: new THREE.Vector2(1, 1) }, uThreshold: { value: 0.65 } })
  const upMat = makeMat(UP_FRAG, { uSrc: { value: null }, uPrev: { value: null }, uTexel: { value: new THREE.Vector2(1, 1) } })
  const compMat = makeMat(COMP_FRAG, {
    uScene: { value: null }, uBloom: { value: null }, uBloomStrength: { value: 0 },
    uShock: { value: [0, 0, 0, 0] }, uHeat: { value: [0, 0, 0, 0] }, uSize: { value: new THREE.Vector2(1, 1) },
  })
  const quad = new THREE.Mesh(quadGeo, downMat)
  const fsScene = new THREE.Scene()
  fsScene.add(quad)
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  let width = 1, height = 1

  const resize = (w, h) => {
    width = Math.max(1, w); height = Math.max(1, h)
    sceneRT.setSize(width, height)
    for (let i = 0; i < mips.length; i++) mips[i].setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1)))
    for (let i = 0; i < ups.length; i++) ups[i].setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1)))
    compMat.uniforms.uSize.value.set(width, height)
  }

  const runPass = (mat, target) => {
    quad.material = mat
    renderer.setRenderTarget(target)
    renderer.clear(true, false, false)
    renderer.render(fsScene, fsCam)
  }

  return {
    resize,
    /** Renders `scene` with post-processing for `quality`. Returns `{ postPasses, bloomPasses }` for budgets/tests. */
    render(scene, camera, fx = {}, quality = 'high') {
      const hasShock = Boolean(fx?.shock?.length)
      const hasHeat = Boolean(fx?.heat?.length)
      if (quality === 'low' || (quality === 'medium' && !hasShock && !hasHeat)) {
        renderer.setRenderTarget(null)
        renderer.clear(true, false, false)
        renderer.render(scene, camera)
        return { postPasses: 0, bloomPasses: 0 }
      }
      renderer.setRenderTarget(sceneRT)
      renderer.clear(true, false, false)
      renderer.render(scene, camera)

      let bloomPasses = 0
      let postPasses = 0
      if (quality === 'high') {
        let prev = sceneRT
        for (let i = 0; i < 4; i++) {
          downMat.uniforms.uSrc.value = prev.texture
          downMat.uniforms.uTexel.value.set(1 / prev.width, 1 / prev.height)
          downMat.uniforms.uThreshold.value = i === 0 ? (fx?.bloom?.threshold ?? 0.65) : 0
          runPass(downMat, mips[i])
          prev = mips[i]
          bloomPasses++
          postPasses++
        }
        for (let i = 3; i > 0; i--) {
          // ping-pong into separate targets: a pass must never sample the texture it renders to
          const src = i === 3 ? mips[3] : ups[i]
          upMat.uniforms.uSrc.value = src.texture
          upMat.uniforms.uPrev.value = mips[i - 1].texture
          upMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height)
          runPass(upMat, ups[i - 1])
          bloomPasses++
          postPasses++
        }
      }
      const cssW = stage.size?.cssW || width
      const cssH = stage.size?.cssH || height
      const s0 = fx?.shock?.[0]
      compMat.uniforms.uShock.value = s0 ? [s0.at.x / cssW, 1 - s0.at.y / cssH, (s0.r / Math.max(cssW, cssH)) * (s0.t ?? 0.5), 1 - (s0.t ?? 0)] : [0, 0, 0, 0]
      const h0 = fx?.heat?.[0]
      compMat.uniforms.uHeat.value = h0 ? [h0.at.x / cssW, 1 - h0.at.y / cssH, h0.r / Math.max(cssW, cssH), h0.t ?? 0] : [0, 0, 0, 0]
      compMat.uniforms.uScene.value = sceneRT.texture
      compMat.uniforms.uBloom.value = (quality === 'high' ? ups[0] : mips[0]).texture
      compMat.uniforms.uBloomStrength.value = quality === 'high' ? (fx?.bloom?.strength ?? 0.6) : 0
      runPass(compMat, null)
      postPasses++
      return { postPasses, bloomPasses }
    },
    dispose() {
      sceneRT.dispose()
      for (const m of mips) m.dispose()
      for (const u of ups) u.dispose()
      quadGeo.dispose()
      downMat.dispose()
      upMat.dispose()
      compMat.dispose()
    },
  }
}

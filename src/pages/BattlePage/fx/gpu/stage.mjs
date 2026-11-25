const sizeFor = (w, h, dpr) => ({ width: Math.max(1, Math.round(w * dpr)), height: Math.max(1, Math.round(h * dpr)), cssW: Math.max(1, w), cssH: Math.max(1, h) })

/**
 * One Three.js WebGL context renders two ordered passes (under, over) onto its canvas, then copies each pass into its
 * 2D output canvas so DOM Pokémon sprites sit cleanly between ground effects and impacts.
 */
export function createStage({ THREE, under, over, dpr = 1, quality = 'high', atlas = null, createCanvas = () => document.createElement('canvas') }) {
  if (!THREE || !under || !over) throw new TypeError('createStage requires THREE and both output canvases')
  const gl = createCanvas()
  const renderer = new THREE.WebGLRenderer({ canvas: gl, alpha: true, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false })
  renderer.setPixelRatio(1)
  renderer.autoClear = false
  const scenes = { under: new THREE.Scene(), over: new THREE.Scene() }
  scenes.under.name = 'under'
  scenes.over.name = 'over'
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10)
  camera.position.z = 1
  const contexts = { under: under.getContext('2d', { alpha: true }), over: over.getContext('2d', { alpha: true }) }
  if (!contexts.under || !contexts.over) throw new Error('FX output canvas needs a 2D context')
  const registry = new Map()
  const size = { width: 1, height: 1, cssW: 1, cssH: 1 }
  let currentQuality = quality
  let post = null
  let disposed = false

  const api = {
    renderer,
    scenes,
    camera,
    size,
    atlas,
    setAtlas(next) { api.atlas = next },
    setPost(p) { post?.dispose?.(); post = p; post?.resize?.(size.width, size.height) },
    resize(w, h) {
      const next = sizeFor(w, h, dpr)
      Object.assign(size, next)
      for (const layer of ['under', 'over']) {
        const canvas = layer === 'under' ? under : over
        canvas.width = next.width
        canvas.height = next.height
      }
      renderer.setSize(next.width, next.height, false)
      post?.resize?.(next.width, next.height)
      camera.left = -next.cssW / 2
      camera.right = next.cssW / 2
      camera.top = next.cssH / 2
      camera.bottom = -next.cssH / 2
      camera.updateProjectionMatrix()
    },
    registerPrimitive(name, factory) {
      if (registry.has(name)) throw new Error(`FX primitive already registered: ${name}`)
      const instance = factory(THREE, api)
      registry.set(name, instance)
      return () => {
        if (registry.get(name) !== instance) return
        instance.dispose?.()
        registry.delete(name)
      }
    },
    setQuality(q) { if (!['high', 'medium', 'low'].includes(q)) throw new RangeError(`unknown FX quality: ${q}`); currentQuality = q },
    frame(jobs, beatTime, wallTime, postFx = null) {
      if (disposed) return
      const active = jobs.filter((j) => {
        const now = j.clock === 'wall' ? wallTime : beatTime
        return now >= j.t0 && now <= j.t1
      })
      const layers = currentQuality === 'low' ? ['over'] : ['under', 'over']
      for (const layer of layers) {
        const at = active.filter((j) => currentQuality === 'low' ? true : j.layer === layer)
        const scene = scenes[layer]
        scene.userData.jobs = at
        scene.userData.beatTime = beatTime
        scene.userData.wallTime = wallTime
        scene.userData.quality = currentQuality
        for (const [primitive, instance] of registry) {
          const owned = at.filter((j) => j.primitive === primitive)
          instance.draw(owned, { beat: beatTime, wall: wallTime }, { quality: currentQuality, layer, size })
        }
        if (layer === 'over' && post && at.length > 0) {
          post.render(scene, camera, postFx ?? {}, currentQuality)
        } else {
          renderer.setRenderTarget(null)
          renderer.clear(true, false, false)
          renderer.render(scene, camera)
        }
        contexts[layer].clearRect(0, 0, size.width, size.height)
        contexts[layer].drawImage(renderer.domElement, 0, 0, size.width, size.height)
      }
      if (currentQuality === 'low') contexts.under.clearRect(0, 0, size.width, size.height)
    },
    info() {
      const calls = renderer.info.render.calls
      return { calls, particles: [...registry.values()].reduce((n, p) => n + (p.particleCount?.() ?? 0), 0), textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries }
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (const instance of registry.values()) instance.dispose?.()
      registry.clear()
      post?.dispose?.()
      post = null
      renderer.dispose()
      renderer.forceContextLoss?.()
      contexts.under.clearRect(0, 0, under.width, under.height)
      contexts.over.clearRect(0, 0, over.width, over.height)
    },
  }
  api.resize(under.clientWidth || 1, under.clientHeight || 1)
  return api
}

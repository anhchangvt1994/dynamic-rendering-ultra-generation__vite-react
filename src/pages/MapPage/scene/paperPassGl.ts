import { DepthTexture, HalfFloatType, Mesh, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, UnsignedIntType, Vector2, WebGLRenderer, WebGLRenderTarget } from 'three'
import { PAPER_PASS, PAPER_VERTEX, paperPassFragment } from './paperPass.mjs'

export type PaperPass = { compile(scene: Scene, camera: PerspectiveCamera): Promise<void>; setSize(w: number, h: number, pixelRatio: number): void; render(scene: Scene, camera: PerspectiveCamera): void; dispose(): void }

/** Renders the scene into a depth-carrying target, then paints it through the paper shader (vuon-giay's PaperPass). */
export function createPaperPass(renderer: WebGLRenderer, fade: [number, number], samples = 4): PaperPass {
  const target = new WebGLRenderTarget(2, 2, { type: HalfFloatType, samples: Math.max(0, Math.min(renderer.capabilities.maxSamples, samples)), depthTexture: new DepthTexture(2, 2, UnsignedIntType) })
  const uniforms = {
    tColor: { value: target.texture }, tDepth: { value: target.depthTexture }, res: { value: new Vector2(1, 1) }, fade: { value: new Vector2(fade[0], fade[1]) },
    px: { value: 1 }, near: { value: 4 }, far: { value: 9000 },
    ...Object.fromEntries(Object.entries(PAPER_PASS).map(([k, v]) => [k, { value: v }])),
  }
  const material = new ShaderMaterial({ uniforms, vertexShader: PAPER_VERTEX, fragmentShader: paperPassFragment(), depthTest: false, depthWrite: false })
  const quad = new Mesh(new PlaneGeometry(2, 2), material)
  const quadScene = new Scene()
  quadScene.add(quad)
  const quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  quad.frustumCulled = false
  return {
    async compile(scene, camera) {
      const previous = renderer.getRenderTarget()
      renderer.setRenderTarget(target)
      const pending = renderer.compileAsync(scene, camera)
      renderer.setRenderTarget(previous)
      await pending
    },
    setSize(w, h, pixelRatio) {
      target.setSize(Math.max(2, Math.floor(w * pixelRatio)), Math.max(2, Math.floor(h * pixelRatio)))
      uniforms.res.value.set(w * pixelRatio, h * pixelRatio)
      uniforms.px.value = pixelRatio
    },
    render(scene, camera) {
      uniforms.near.value = camera.near
      uniforms.far.value = camera.far
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      renderer.render(quadScene, quadCamera)
    },
    dispose() {
      target.depthTexture?.dispose()
      target.dispose()
      material.dispose()
      quad.geometry.dispose()
    },
  }
}

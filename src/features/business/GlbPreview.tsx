import { Component, Suspense, useMemo, type ReactNode } from 'react'
import { Bounds, Center, ContactShadows, OrbitControls, useGLTF } from '@react-three/drei'

import { SceneCanvas } from '@/three/Canvas'

/**
 * A read-only 3D preview of any `.glb` URL — a store's generated or uploaded
 * model. The shared `ProductViewer` only knows registry models, so this is
 * the small viewer for files that arrive at runtime: neutral studio light,
 * auto-framed, orbitable, nothing to edit.
 */

function Model({ url }: { url: string }) {
  // Draco off, meshopt on: the decoder is bundled, nothing is fetched from a CDN.
  const gltf = useGLTF(url, false, true)
  const scene = useMemo(() => gltf.scene.clone(true), [gltf])
  return <primitive object={scene} />
}

class Catch extends Component<{ fallback: ReactNode; children: ReactNode; resetKey: string }, { failed: boolean; key: string }> {
  state = { failed: false, key: this.props.resetKey }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  static getDerivedStateFromProps(props: { resetKey: string }, state: { failed: boolean; key: string }) {
    return props.resetKey !== state.key ? { failed: false, key: props.resetKey } : null
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export function GlbPreview({
  url,
  label,
  autoRotate = true,
  fallback = null,
  className,
}: {
  url: string
  label?: string
  autoRotate?: boolean
  fallback?: ReactNode
  className?: string
}) {
  return (
    <Catch resetKey={url} fallback={fallback}>
      <SceneCanvas
        className={className}
        style={{ width: '100%', height: '100%' }}
        frameloop="always"
        interactive
        shadows={false}
        label={label}
        fallback={fallback}
      >
        <color attach="background" args={['#F3EEE6']} />
        <hemisphereLight args={['#FFF8EF', '#D9CBB6', 0.9]} />
        <ambientLight intensity={0.35} />
        <directionalLight position={[3, 5, 4]} intensity={1.7} />
        <directionalLight position={[-4, 2, -3]} intensity={0.5} />
        <Suspense fallback={null}>
          <Bounds fit clip observe margin={1.25}>
            <Center top>
              <Model url={url} />
            </Center>
          </Bounds>
          <ContactShadows position={[0, 0, 0]} opacity={0.35} scale={6} blur={2.4} far={2} frames={1} />
        </Suspense>
        <OrbitControls makeDefault autoRotate={autoRotate} autoRotateSpeed={0.9} enablePan={false} enableDamping />
      </SceneCanvas>
    </Catch>
  )
}

export default GlbPreview

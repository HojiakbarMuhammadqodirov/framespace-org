/**
 * Dev-only preview stage: a lit studio floor with a labelled lineup of 3D
 * pieces, for checking models by eye (and by headless screenshot).
 *
 * Used by the pages under /dev/* (registered in src/router.tsx only in dev).
 * Every lineup page renders <Stage> with a list of cells; each cell is any 3D
 * content drawn in the furniture convention: metres, origin on the floor at
 * the footprint centre, front facing +Z.
 *
 * URL params understood by every page:
 *   ?view=front|top|iso   camera direction (default iso)
 *   ?cols=N               cells per row (default 6)
 *   ?only=a,b             only the cells whose key is listed
 *   ?wall=1               draw a back wall behind each cell (z = -depth/2)
 */
import { Suspense, useMemo, type ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import { Environment, Html, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'

import { GeoCache } from '@/three/furniture/geometry'
import { FurnitureGeoContext } from '@/three/furniture/models'
import { hdriUrl } from '@/three/furniture/assets'

export interface Cell {
  key: string
  label: string
  /** Footprint in metres, used for spacing and the dimension caption. */
  w: number
  d: number
  h: number
  node: ReactNode
  /** Lift the content (e.g. wall-mounted things drawn at their sill). */
  y?: number
}

function params() {
  const q = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)
  return {
    view: (q.get('view') ?? 'iso') as 'front' | 'top' | 'iso',
    cols: Math.max(1, Number(q.get('cols') ?? 6) || 6),
    only: q.get('only')?.split(',').filter(Boolean) ?? null,
    wall: q.get('wall') === '1',
    /** One piece, tightly framed on pure white with no captions: a product shot. */
    packshot: q.get('packshot') === '1',
  }
}

export function Stage({ cells, title }: { cells: Cell[]; title: string }) {
  const { view, cols, only, wall, packshot } = params()
  const list = only ? cells.filter((c) => only.includes(c.key)) : cells
  const geo = useMemo(() => new GeoCache('high'), [])

  const gap = 0.9
  const cellW = Math.max(1.2, ...list.map((c) => c.w)) + gap
  const cellD = Math.max(1.2, ...list.map((c) => c.d)) + gap * 1.4
  const rows = Math.ceil(list.length / cols)
  const usedCols = Math.min(cols, list.length)
  const spanX = usedCols * cellW
  const spanZ = rows * cellD
  const tallest = Math.max(1, ...list.map((c) => c.h + (c.y ?? 0)))
  const reach = Math.max(spanX, spanZ, tallest * 2)

  // Fit the whole grid: distance from the frustum (fov 35°) and the larger of
  // the grid's width and height on screen.
  const fit = Math.max(spanX, tallest * 1.6, 2) / (2 * Math.tan((35 * Math.PI) / 360))
  const camera: [number, number, number] =
    view === 'front'
      ? [0, tallest * 0.55, spanZ / 2 + fit * 1.05]
      : view === 'top'
        ? [0, Math.max(spanX, spanZ) * 1.5 + 2, 0.001]
        : [fit * 0.45, tallest * 0.5 + fit * 0.55, spanZ / 2 + fit * 0.8]
  if (packshot && list[0]) {
    // Three-quarter view from slightly above, framed on the piece's own box.
    const c = list[0]
    const r = Math.hypot(c.w, c.d, c.h) * 0.62
    const dist = r / Math.tan((35 * Math.PI) / 360)
    const y0 = (c.y ?? 0) + c.h / 2
    camera[0] = -spanX / 2 + cellW / 2 + dist * 0.42
    camera[1] = y0 + dist * 0.3
    camera[2] = -spanZ / 2 + cellD / 2 + dist * 0.85
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: packshot ? '#ffffff' : '#ece7df' }}>
      <div
        style={{
          display: packshot ? 'none' : undefined,
          position: 'absolute',
          zIndex: 2,
          top: 8,
          left: 12,
          font: '600 14px system-ui',
          color: '#2a1d16',
        }}
      >
        {title} · {list.length} pieces
      </div>
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ antialias: true, stencil: true, preserveDrawingBuffer: true }}
        camera={{ position: camera, fov: 35, near: 0.05, far: 200 }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping
          gl.toneMappingExposure = 1
        }}
      >
        <FurnitureGeoContext.Provider value={geo}>
          <Suspense fallback={null}>
            <Environment files={hdriUrl('day')} environmentIntensity={0.7} />
          </Suspense>
          <ambientLight intensity={0.15} />
          <directionalLight
            position={[4, 9, 6]}
            intensity={2.2}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-reach}
            shadow-camera-right={reach}
            shadow-camera-top={reach}
            shadow-camera-bottom={-reach}
            shadow-bias={-0.0004}
          />
          {packshot ? (
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[reach * 4, reach * 4]} />
              <shadowMaterial opacity={0.18} />
            </mesh>
          ) : (
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[reach * 4, reach * 4]} />
              <meshStandardMaterial color="#d9d2c6" roughness={0.9} />
            </mesh>
          )}
          <group position={[-spanX / 2 + cellW / 2, 0, -spanZ / 2 + cellD / 2]}>
            {list.map((cell, i) => {
              const x = (i % cols) * cellW
              const z = Math.floor(i / cols) * cellD
              return (
                <group key={cell.key} position={[x, 0, z]}>
                  {wall && (
                    <mesh position={[0, 1.4, -cell.d / 2 - 0.06]} receiveShadow>
                      <boxGeometry args={[cell.w + 0.6, 2.8, 0.12]} />
                      <meshStandardMaterial color="#f1ece4" roughness={0.95} />
                    </mesh>
                  )}
                  <Suspense fallback={null}>
                    <group position={[0, cell.y ?? 0, 0]}>{cell.node}</group>
                  </Suspense>
                  {!packshot && <Html position={[0, 0.01, cell.d / 2 + 0.25]} center style={{ pointerEvents: 'none' }}>
                    <div
                      style={{
                        font: '500 11px system-ui',
                        color: '#2a1d16',
                        whiteSpace: 'nowrap',
                        textAlign: 'center',
                        background: 'rgba(255,255,255,.7)',
                        padding: '1px 5px',
                        borderRadius: 4,
                      }}
                    >
                      {cell.label}
                      <br />
                      {Math.round(cell.w * 100)}×{Math.round(cell.d * 100)}×{Math.round(cell.h * 100)} cm
                    </div>
                  </Html>}
                </group>
              )
            })}
          </group>
          <OrbitControls
            makeDefault
            target={
              packshot && list[0]
                ? [-spanX / 2 + cellW / 2, (list[0].y ?? 0) + list[0].h * 0.5, -spanZ / 2 + cellD / 2]
                : [0, tallest * 0.35, 0]
            }
          />
        </FurnitureGeoContext.Provider>
      </Canvas>
    </div>
  )
}

export default Stage

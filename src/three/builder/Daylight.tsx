import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, Sky } from '@react-three/drei'
import { Sky as SkyImpl } from 'three-stdlib'

import { findWall, footprint, wallPoint } from '@/features/room-builder/geometry'
import { fixtureDims, holeOf } from '@/features/room-builder/fixtures'
import { lightingFor, sunDirection, type LightingRig } from '@/features/room-builder/environment'
import { QUALITY } from '@/features/room-builder/quality'
import { useBuilder } from '@/features/room-builder/store'
import type { Wall } from '@/features/room-builder/types'
import { hdriUrl } from '../furniture/assets'
import { LightShaft } from '../effects/LightShaft'
import { SoftEnvironment, ToneMapping } from '../effects/Studio'
import { useSceneReducedMotion } from '../Canvas'

/**
 * Physically based daylight for the room builder, driven by the scene's
 * environment (time of day, orientation, weather, light mood, lamps).
 *
 * - A real sun: one directional light whose direction comes from the hour and
 *   the room's compass orientation, with a shadow camera fitted tightly to the
 *   room so a 2k map gives crisp window-frame shadows.
 * - The sun only gets in through the windows. Exterior walls and the ceiling
 *   cast shadows through invisible casters cut with the window openings, so
 *   the sunlit patch on the floor is the window's shape — and walls the editor
 *   hides to let you look in still block the light.
 * - Image-based light from a Poly Haven HDRI chosen per time and weather,
 *   with a sky/ground hemisphere for the bounce.
 * - The windows show a sky: drei's physical <Sky> when it is clear, a dome
 *   for overcast, rain, snow and night, drawn only inside the glass through a
 *   stencil mask (see `glassMask` in kit.ts), so no wall needs a hole cut.
 * - Light shafts through sunny windows; rain or snow falling outside them.
 * - Interior lamps: a ceiling light and every floor lamp, dimmable.
 *
 * Low tier keeps only the lights and the baked soft environment: no shadows,
 * no HDRI download, no sky pass, no particles.
 */

/** AgX: the filmic curve that keeps a sunlit wall from clipping to white. */
const TONE = 'agx' as const

/* -------------------------------------------------------------- lighting */

export function useLightingRig(): LightingRig {
  const env = useBuilder((s) => s.scene.environment)
  return useMemo(() => lightingFor(env), [env])
}

function colorsClose(a: THREE.Color, b: THREE.Color): boolean {
  return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 2e-3
}

const STENCIL_SKY = 1

export function DaylightRig() {
  const env = useBuilder((s) => s.scene.environment)
  const room = useBuilder((s) => s.scene.room)
  const tier = useBuilder((s) => s.quality)
  const q = QUALITY[tier]
  const rig = useLightingRig()

  const sun = useRef<THREE.DirectionalLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const fill = useRef<THREE.DirectionalLight>(null)
  const ceiling = useRef<THREE.PointLight>(null)
  const invalidate = useThree((s) => s.invalidate)
  const scene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)

  const centre = useMemo(() => new THREE.Vector3(room.width / 2, room.height * 0.4, room.depth / 2), [room])
  // Radius of the room's bounding sphere: the shadow camera only has to see it.
  const radius = 0.5 * Math.hypot(room.width, room.depth, room.height) + 0.4
  const distance = radius + 6

  const target = useMemo(() => {
    const object = new THREE.Object3D()
    object.position.copy(centre)
    return object
  }, [centre])

  const wanted = useMemo(() => {
    const [x, y, z] = sunDirection(env)
    // Below the horizon the light still needs a position; it is dark anyway.
    return new THREE.Vector3(x, Math.max(y, 0.05), z).normalize().multiplyScalar(distance).add(centre)
  }, [env, distance, centre])

  const targets = useMemo(
    () => ({
      sunColor: new THREE.Color(rig.sun.color),
      skyColor: new THREE.Color(rig.sky.color),
      groundColor: new THREE.Color(rig.sky.ground),
      lampColor: new THREE.Color(rig.lampColor),
    }),
    [rig]
  )

  const cur = useRef({
    ready: false,
    pos: new THREE.Vector3(),
    sunColor: new THREE.Color(),
    skyColor: new THREE.Color(),
    groundColor: new THREE.Color(),
    lampColor: new THREE.Color(),
    sun: 0,
    sky: 0,
    env: 0,
    exposure: 1,
    lamps: 0,
  })

  useFrame((_, raw) => {
    const delta = Math.min(raw, 1 / 30)
    const c = cur.current
    const k = c.ready ? Math.min(1, delta * 5) : 1
    c.ready = true
    c.pos.lerp(wanted, k)
    c.sunColor.lerp(targets.sunColor, k)
    c.skyColor.lerp(targets.skyColor, k)
    c.groundColor.lerp(targets.groundColor, k)
    c.lampColor.lerp(targets.lampColor, k)
    c.sun += (rig.sun.intensity - c.sun) * k
    c.sky += (rig.sky.intensity - c.sky) * k
    c.env += (rig.env.intensity - c.env) * k
    c.exposure += (rig.exposure - c.exposure) * k
    c.lamps += (rig.lamps - c.lamps) * k

    scene.environmentIntensity = c.env
    gl.toneMappingExposure = c.exposure

    if (sun.current) {
      sun.current.position.copy(c.pos)
      sun.current.color.copy(c.sunColor)
      sun.current.intensity = c.sun
    }
    if (hemi.current) {
      hemi.current.color.copy(c.skyColor)
      hemi.current.groundColor.copy(c.groundColor)
      hemi.current.intensity = c.sky
    }
    if (fill.current) fill.current.intensity = 0.12 * rig.daylight
    if (ceiling.current) {
      ceiling.current.color.copy(c.lampColor)
      ceiling.current.intensity = c.lamps * 16
    }

    const settling =
      c.pos.distanceToSquared(wanted) > 1e-5 ||
      Math.abs(c.sun - rig.sun.intensity) > 1e-3 ||
      Math.abs(c.sky - rig.sky.intensity) > 1e-3 ||
      Math.abs(c.env - rig.env.intensity) > 1e-3 ||
      Math.abs(c.exposure - rig.exposure) > 1e-3 ||
      Math.abs(c.lamps - rig.lamps) > 1e-3 ||
      !colorsClose(c.sunColor, targets.sunColor) ||
      !colorsClose(c.skyColor, targets.skyColor)
    if (settling) invalidate()
  })

  // Dev only: lets a console or browser test inspect the lit scene.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __fsThree?: unknown }).__fsThree = { scene, gl }
  }, [scene, gl])

  const shadowMap = tier === 'high' ? 2048 : q.shadowMap

  return (
    <>
      <ToneMapping mode={TONE} exposure={rig.exposure} />
      {tier === 'high' ? (
        <Suspense fallback={<SoftEnvironment mood="daylight" intensity={0.5} resolution={64} />}>
          <Environment files={hdriUrl(rig.env.key)} environmentIntensity={rig.env.intensity} />
        </Suspense>
      ) : (
        <SoftEnvironment
          mood={rig.daylight < 0.35 ? 'evening' : 'daylight'}
          intensity={0.5}
          resolution={32}
        />
      )}
      <hemisphereLight ref={hemi} />
      <primitive object={target} />
      <directionalLight
        ref={sun}
        target={target}
        castShadow={q.shadows}
        shadow-mapSize={[shadowMap, shadowMap]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={4}
        shadow-camera-near={Math.max(0.1, distance - radius - 1)}
        shadow-camera-far={distance + radius + 1}
        shadow-camera-left={-radius}
        shadow-camera-right={radius}
        shadow-camera-top={radius}
        shadow-camera-bottom={-radius}
      />
      {/* Unshadowed fill so front faces read while editing; fades with the day. */}
      {q.detail && (
        <directionalLight
          ref={fill}
          position={[centre.x - room.width, room.height * 2, centre.z + room.depth]}
          color="#e4d9cb"
        />
      )}
      <CeilingLight lightRef={ceiling} />
      {q.shadows && <ShadowCasters />}
    </>
  )
}

/** A flush ceiling light: the room's main lamp, dimmable from the panel. */
function CeilingLight({ lightRef }: { lightRef: React.RefObject<THREE.PointLight | null> }) {
  const room = useBuilder((s) => s.scene.room)
  const rig = useLightingRig()
  const disc = useRef<THREE.Mesh>(null)
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: '#efebe4', toneMapped: false }), [])
  useEffect(() => () => material.dispose(), [material])

  useEffect(() => {
    // Off: painted plaster. On: the diffuser glows in the lamp's colour.
    const on = rig.lamps > 0.02
    material.color.set(on ? rig.lampColor : '#d9d4cc')
    if (on) material.color.multiplyScalar(1 + rig.lamps * 2.2)
  }, [material, rig.lamps, rig.lampColor])

  useFrame(({ camera }) => {
    if (disc.current) disc.current.visible = camera.position.y < room.height - 0.02
  })

  const y = room.height
  return (
    <>
      <pointLight ref={lightRef} position={[room.width / 2, y - 0.35, room.depth / 2]} decay={2} distance={0} />
      <mesh
        ref={disc}
        position={[room.width / 2, y - 0.012, room.depth / 2]}
        rotation={[Math.PI / 2, 0, 0]}
        material={material}
        raycast={() => null}
      >
        <circleGeometry args={[0.17, 32]} />
      </mesh>
    </>
  )
}

/* -------------------------------------------------------- shadow casters */

const casterMaterial = new THREE.MeshBasicMaterial({
  colorWrite: false,
  depthWrite: false,
  side: THREE.DoubleSide,
  shadowSide: THREE.DoubleSide,
})

/**
 * Exterior walls (with their window openings cut out) and the ceiling, as
 * shadow-only geometry. They never draw a pixel and never hide with the
 * editor's cut-away walls, so sunlight enters through the windows only.
 */
function ShadowCasters() {
  const room = useBuilder((s) => s.scene.room)
  const fixtures = useBuilder((s) => s.scene.fixtures)
  const walls = useBuilder((s) => s.walls)
  const wallList = useMemo(() => walls(), [walls, room]) // eslint-disable-line react-hooks/exhaustive-deps

  const geometries = useMemo(() => {
    const out: Array<{ key: string; geometry: THREE.BufferGeometry; wall: Wall | null }> = []
    for (const wall of wallList) {
      if (wall.interior) continue
      const shape = new THREE.Shape()
      // Overlapping its neighbours and sunk below the floor: a seam would
      // leak a hairline of sun along the skirting.
      shape.moveTo(-0.3, -0.4)
      shape.lineTo(wall.length + 0.3, -0.4)
      shape.lineTo(wall.length + 0.3, room.height + 0.1)
      shape.lineTo(-0.3, room.height + 0.1)
      shape.closePath()
      for (const f of fixtures) {
        // Sun comes in through glass and open passages, not through a door leaf.
        if (f.wall !== wall.id || f.kind === 'door') continue
        const cut = holeOf(f, room.height, wall.length)
        if (!cut) continue
        const hole = new THREE.Path()
        const x0 = Math.max(0.02, cut.t - cut.w / 2)
        const x1 = Math.min(wall.length - 0.02, cut.t + cut.w / 2)
        // A floor-length opening still leaves the caster closed below the floor.
        const y0 = Math.max(0.01, cut.sill)
        hole.moveTo(x0, y0)
        hole.lineTo(x0, cut.sill + cut.h)
        hole.lineTo(x1, cut.sill + cut.h)
        hole.lineTo(x1, y0)
        hole.closePath()
        shape.holes.push(hole)
      }
      out.push({ key: wall.id, geometry: new THREE.ShapeGeometry(shape), wall })
    }
    const poly = footprint(room)
    const lid = new THREE.Shape()
    poly.forEach((p, i) => (i === 0 ? lid.moveTo(p.x, -p.z) : lid.lineTo(p.x, -p.z)))
    lid.closePath()
    out.push({ key: 'lid', geometry: new THREE.ShapeGeometry(lid), wall: null })
    return out
  }, [wallList, fixtures, room])

  useEffect(() => () => geometries.forEach((g) => g.geometry.dispose()), [geometries])

  return (
    <group>
      {geometries.map(({ key, geometry, wall }) =>
        wall ? (
          <mesh
            key={key}
            geometry={geometry}
            material={casterMaterial}
            castShadow
            raycast={() => null}
            position={[wall.a.x + wall.nx * wall.thickness * 0.5, 0, wall.a.z + wall.nz * wall.thickness * 0.5]}
            rotation={[0, wall.angle, 0]}
          />
        ) : (
          <mesh
            key={key}
            geometry={geometry}
            material={casterMaterial}
            castShadow
            raycast={() => null}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, room.height + 0.04, 0]}
          />
        )
      )}
    </group>
  )
}

/* ------------------------------------------------------ sky in the window */

function stencilled<M extends THREE.Material>(material: M): M {
  material.stencilWrite = true
  material.stencilRef = STENCIL_SKY
  material.stencilFunc = THREE.EqualStencilFunc
  material.stencilFail = THREE.KeepStencilOp
  material.stencilZFail = THREE.KeepStencilOp
  material.stencilZPass = THREE.KeepStencilOp
  material.depthTest = false
  material.depthWrite = false
  return material
}

const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vDir = world.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

const DOME_FRAG = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSun;
uniform float uNight;
varying vec3 vDir;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -1.0, 1.0);
  vec3 sky = mix(uHorizon, uZenith, pow(max(h, 0.0), 0.55));
  // A brighter patch where the hidden sun is, so overcast still has a direction.
  sky += uHorizon * 0.25 * pow(max(dot(d, uSun), 0.0), 6.0) * (1.0 - uNight);
  // Stars: sparse, only well above the horizon, only at night.
  vec3 cell = floor(d * 380.0);
  float star = step(0.9975, hash(cell)) * smoothstep(0.1, 0.4, h) * uNight;
  sky += vec3(star * 0.9);
  vec3 col = mix(sky, uGround, smoothstep(0.0, -0.05, h));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

/**
 * What the windows show. Stencil-tested against the glass mask, depth test
 * off: it paints exactly the glass pixels nothing in the room stands in front
 * of. The sky box follows the camera so it never reaches the far plane.
 */
export function WindowSky() {
  const env = useBuilder((s) => s.scene.environment)
  const rig = useLightingRig()
  const skyRef = useRef<SkyImpl>(null)
  const domeRef = useRef<THREE.Mesh>(null)

  const sunDir = useMemo(() => {
    const [x, y, z] = sunDirection(env)
    return new THREE.Vector3(x, y, z).normalize()
  }, [env])

  const ground = useMemo(
    () => new THREE.Color('#5d6150').lerp(new THREE.Color('#0c0e12'), 1 - rig.daylight),
    [rig.daylight]
  )

  // One cloned material per sky, so nothing else using drei's <Sky> is touched.
  const skyMaterial = useMemo(() => {
    const base = (SkyImpl as unknown as { material: THREE.ShaderMaterial }).material
    const material = stencilled(base.clone())
    material.uniforms.uBrightness = { value: 1 }
    material.uniforms.uGround = { value: new THREE.Color() }
    material.uniforms.uTint = { value: new THREE.Color() }
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uBrightness = material.uniforms.uBrightness
      shader.uniforms.uGround = material.uniforms.uGround
      shader.uniforms.uTint = material.uniforms.uTint
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'uniform float uBrightness;\nuniform vec3 uGround;\nuniform vec3 uTint;\nvoid main() {')
        .replace(
          'gl_FragColor = vec4( retColor, 1.0 );',
          'retColor = mix(retColor * uBrightness * uTint, uGround, smoothstep(0.0, -0.05, direction.y));\ngl_FragColor = vec4( retColor, 1.0 );'
        )
    }
    return material
  }, [])

  const domeMaterial = useMemo(
    () =>
      stencilled(
        new THREE.ShaderMaterial({
          vertexShader: DOME_VERT,
          fragmentShader: DOME_FRAG,
          side: THREE.BackSide,
          uniforms: {
            uZenith: { value: new THREE.Color() },
            uHorizon: { value: new THREE.Color() },
            uGround: { value: new THREE.Color() },
            uSun: { value: new THREE.Vector3(0, 1, 0) },
            uNight: { value: 0 },
          },
        })
      ),
    []
  )

  useEffect(
    () => () => {
      skyMaterial.dispose()
      domeMaterial.dispose()
    },
    [skyMaterial, domeMaterial]
  )

  useEffect(() => {
    const sky = skyRef.current
    if (sky) {
      sky.visible = rig.window.kind === 'physical'
      sky.material = skyMaterial
      sky.renderOrder = 2
      sky.frustumCulled = false
    }
    // Written here as well as through drei's props: those landed on the shared
    // material before the swap above.
    ;(skyMaterial.uniforms.sunPosition.value as THREE.Vector3).copy(sunDir)
    skyMaterial.uniforms.turbidity.value = rig.window.turbidity
    skyMaterial.uniforms.rayleigh.value = rig.window.rayleigh
    skyMaterial.uniforms.mieCoefficient.value = 0.005
    skyMaterial.uniforms.mieDirectionalG.value = 0.8
    skyMaterial.uniforms.uBrightness.value = rig.window.brightness
    ;(skyMaterial.uniforms.uTint.value as THREE.Color).set(rig.window.tint)
    ;(skyMaterial.uniforms.uGround.value as THREE.Color).copy(ground)
    const u = domeMaterial.uniforms
    ;(u.uZenith.value as THREE.Color).set(rig.window.zenith)
    ;(u.uHorizon.value as THREE.Color).set(rig.window.horizon)
    ;(u.uGround.value as THREE.Color).copy(ground)
    ;(u.uSun.value as THREE.Vector3).copy(sunDir)
    u.uNight.value = env.weather === 'clear' ? 1 - rig.daylight : 0
  }, [skyMaterial, domeMaterial, rig, ground, sunDir, env.weather])

  useFrame(({ camera }) => {
    skyRef.current?.position.copy(camera.position)
    domeRef.current?.position.copy(camera.position)
  })

  const physical = rig.window.kind === 'physical'
  return (
    <>
      <Sky
        ref={skyRef}
        distance={40}
        sunPosition={sunDir}
        turbidity={rig.window.turbidity}
        rayleigh={rig.window.rayleigh}
        mieCoefficient={0.005}
        mieDirectionalG={0.8}
      />
      <mesh ref={domeRef} visible={!physical} material={domeMaterial} renderOrder={2} frustumCulled={false} raycast={() => null}>
        <sphereGeometry args={[30, 32, 16]} />
      </mesh>
    </>
  )
}

/* ---------------------------------------------------------- light shafts */

interface PlacedWindow {
  id: string
  wall: Wall
  centre: THREE.Vector3
  w: number
  h: number
}

function useWindows(): PlacedWindow[] {
  const room = useBuilder((s) => s.scene.room)
  const fixtures = useBuilder((s) => s.scene.fixtures)
  const walls = useBuilder((s) => s.walls)
  return useMemo(() => {
    const list = walls()
    return fixtures.flatMap((f) => {
      if (f.kind !== 'window') return []
      const wall = findWall(list, f.wall)
      if (!wall || wall.interior) return []
      const size = fixtureDims(f, room.height, wall.length)
      const at = wallPoint(wall, f.t)
      return [
        {
          id: f.id,
          wall,
          centre: new THREE.Vector3(at.x, size.sill + size.h / 2, at.z),
          w: size.w,
          h: size.h,
        },
      ]
    })
    // `room` changes re-derive the walls.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixtures, walls, room])
}

/** Hazy beams from each window the sun is actually shining through. */
export function WindowShafts() {
  const env = useBuilder((s) => s.scene.environment)
  const rig = useLightingRig()
  const windows = useWindows()
  if (!rig.shafts) return null
  const [sx, sy, sz] = sunDirection(env)
  if (sy <= 0.03) return null
  return (
    <>
      {windows.map((win) => {
        // The sun has to be on the outside of this wall.
        const facing = sx * win.wall.nx + sz * win.wall.nz
        if (facing < 0.12) return null
        const origin = win.centre.clone().addScaledVector(new THREE.Vector3(win.wall.nx, 0, win.wall.nz), -0.06)
        const travel = Math.min(5.5, (origin.y - 0.02) / sy)
        const target = origin.clone().addScaledVector(new THREE.Vector3(-sx, -sy, -sz), travel)
        const strength = Math.min(1, facing * 1.4) * Math.min(1, rig.sun.intensity / 2.5)
        const key = `${win.id}:${origin.toArray().map((n) => n.toFixed(2))}:${target.toArray().map((n) => n.toFixed(2))}:${rig.sun.color}`
        return (
          <LightShaft
            key={key}
            origin={origin.toArray() as [number, number, number]}
            target={target.toArray() as [number, number, number]}
            width={win.w * 0.95}
            color={rig.sun.color}
            opacity={0.07 * strength}
          />
        )
      })}
    </>
  )
}

/* ---------------------------------------------------------- rain & snow */

const RAIN_VERT = /* glsl */ `
attribute vec3 aSeed;
attribute float aEnd;
uniform float uTime;
uniform vec3 uBox;
varying float vFade;
void main() {
  float fall = mod(aSeed.y * uBox.y - uTime * 7.5, uBox.y);
  vec3 p = vec3((aSeed.x - 0.5) * uBox.x + 0.18 * (fall / uBox.y), fall - uBox.y * 0.5, (aSeed.z - 0.5) * uBox.z);
  p.y += aEnd * 0.22;
  p.x += aEnd * 0.03;
  vFade = 1.0 - aEnd * 0.6;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`
const RAIN_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vFade;
void main() { gl_FragColor = vec4(uColor, uOpacity * vFade); }
`
const SNOW_VERT = /* glsl */ `
attribute vec3 aSeed;
uniform float uTime;
uniform vec3 uBox;
void main() {
  float fall = mod(aSeed.y * uBox.y - uTime * (0.55 + aSeed.x * 0.35), uBox.y);
  float sway = sin(uTime * (0.8 + aSeed.z) + aSeed.x * 40.0) * 0.12;
  vec3 p = vec3((aSeed.x - 0.5) * uBox.x + sway, fall - uBox.y * 0.5, (aSeed.z - 0.5) * uBox.z);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = (2.0 + aSeed.z * 2.5) * (6.0 / max(-mv.z, 0.5));
  gl_Position = projectionMatrix * mv;
}
`
const SNOW_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
void main() {
  float d = length(gl_PointCoord - 0.5);
  gl_FragColor = vec4(uColor, uOpacity * smoothstep(0.5, 0.15, d));
}
`

function precipitationGeometry(kind: 'rain' | 'snow', count: number) {
  const geometry = new THREE.BufferGeometry()
  const per = kind === 'rain' ? 2 : 1
  const seeds = new Float32Array(count * per * 3)
  const ends = new Float32Array(count * per)
  for (let i = 0; i < count; i++) {
    const s = [Math.random(), Math.random(), Math.random()]
    for (let j = 0; j < per; j++) {
      seeds.set(s, (i * per + j) * 3)
      ends[i * per + j] = j
    }
  }
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3))
  if (kind === 'rain') geometry.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1))
  // Positions are computed in the shader; three still wants an attribute.
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * per * 3), 3))
  return geometry
}

/**
 * Rain streaks or snowflakes falling outside each window. One draw call per
 * window; the motion is a time uniform, so the CPU does nothing per drop.
 * The canvas renders on demand, so while it falls the scene asks for ~30
 * frames a second — and none at all under reduced motion.
 */
export function Precipitation() {
  const rig = useLightingRig()
  const windows = useWindows()
  const kind = rig.precipitation
  const reduced = useSceneReducedMotion()
  const invalidate = useThree((s) => s.invalidate)

  const box = useMemo(() => new THREE.Vector3(2.6, 3.2, 2.4), [])
  const geometry = useMemo(() => (kind ? precipitationGeometry(kind, kind === 'rain' ? 520 : 380) : null), [kind])
  const material = useMemo(() => {
    if (!kind) return null
    return stencilled(
      new THREE.ShaderMaterial({
        vertexShader: kind === 'rain' ? RAIN_VERT : SNOW_VERT,
        fragmentShader: kind === 'rain' ? RAIN_FRAG : SNOW_FRAG,
        transparent: true,
        uniforms: {
          uTime: { value: 0 },
          uBox: { value: box },
          uColor: { value: new THREE.Color(kind === 'rain' ? '#c9d3dc' : '#ffffff') },
          uOpacity: { value: kind === 'rain' ? 0.42 : 0.9 },
        },
      })
    )
  }, [kind, box])

  useEffect(
    () => () => {
      geometry?.dispose()
      material?.dispose()
    },
    [geometry, material]
  )

  useEffect(() => {
    if (!material) return
    // Darker outside at night: the drops catch less light.
    material.uniforms.uOpacity.value = (kind === 'rain' ? 0.42 : 0.9) * (0.35 + 0.65 * rig.daylight)
    invalidate()
  }, [material, kind, rig.daylight, invalidate])

  useEffect(() => {
    if (!kind || reduced) return
    const id = window.setInterval(() => invalidate(), 33)
    return () => window.clearInterval(id)
  }, [kind, reduced, invalidate])

  useFrame(({ clock }) => {
    if (material && !reduced) material.uniforms.uTime.value = clock.elapsedTime
  })

  if (!kind || !geometry || !material) return null
  return (
    <>
      {windows.map((win) => {
        const out = win.wall.thickness + box.z / 2 + 0.15
        const pos: [number, number, number] = [
          win.centre.x + win.wall.nx * out,
          win.centre.y + 0.2,
          win.centre.z + win.wall.nz * out,
        ]
        return kind === 'rain' ? (
          <lineSegments
            key={win.id}
            geometry={geometry}
            material={material}
            position={pos}
            rotation={[0, win.wall.angle, 0]}
            renderOrder={3}
            frustumCulled={false}
            raycast={() => null}
          />
        ) : (
          <points
            key={win.id}
            geometry={geometry}
            material={material}
            position={pos}
            rotation={[0, win.wall.angle, 0]}
            renderOrder={3}
            frustumCulled={false}
            raycast={() => null}
          />
        )
      })}
    </>
  )
}

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'

import { azimuthOf, yawQuaternion } from '@/features/live/orientation'
import { gyroSource } from '@/features/room-builder/lookAround'
import { useBuilder } from '@/features/room-builder/store'

/**
 * "Look around": inside the room, the phone becomes the camera.
 *
 * The camera stands at eye height where the walk view put it, and its
 * orientation is the device's (the same quaternion maths as the live
 * panorama, src/features/live/orientation.ts) turned so that the direction
 * the camera faced when the mode began is where the phone points now —
 * nobody has to stand facing north for the room to line up.
 *
 * Orbit controls are off for the duration; when the mode ends they take over
 * again looking where the phone last looked.
 */

const EYE = 1.55

interface ControlsLike {
  enabled: boolean
  target: THREE.Vector3
  update: () => void
}

export function LookAround() {
  const on = useBuilder((s) => s.lookAround)
  const room = useBuilder((s) => s.scene.room)
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as unknown as ControlsLike | null
  const invalidate = useThree((s) => s.invalidate)
  const offset = useRef(new THREE.Quaternion())
  const aligned = useRef(false)

  useEffect(() => {
    if (!on) return
    aligned.current = false
    if (controls) controls.enabled = false
    // Stand inside, at eye height, wherever the walk view had the camera.
    const p = camera.position
    p.set(
      THREE.MathUtils.clamp(p.x, 0.3, room.width - 0.3),
      Math.min(EYE, room.height - 0.4),
      THREE.MathUtils.clamp(p.z, 0.3, room.depth - 0.3)
    )
    // The sensor runs its own rAF loop; each smoothed reading asks for a frame.
    const off = gyroSource.current?.subscribe(() => invalidate())
    invalidate()
    return () => {
      off?.()
      if (controls) {
        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)
        controls.target.copy(camera.position).addScaledVector(forward, 1.2)
        controls.enabled = true
        controls.update()
      }
      invalidate()
    }
    // `room` is read once at the start; resizing mid-look is not a thing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, camera, controls, invalidate])

  useFrame(() => {
    if (!on) return
    const frame = gyroSource.current?.frame.current
    if (!frame?.live) return
    if (!aligned.current) {
      // Map the phone's current heading onto the camera's current heading.
      const camAz = azimuthOf(camera.quaternion)
      const devAz = azimuthOf(frame.quaternion)
      yawQuaternion(offset.current, -(camAz - devAz))
      aligned.current = true
    }
    camera.quaternion.copy(offset.current).multiply(frame.quaternion)
  })

  return null
}

export default LookAround

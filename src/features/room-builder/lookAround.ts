/**
 * The phone's orientation sensor, handed from the page (which owns the iOS
 * permission tap) to the 3D scene (which drives the camera with it).
 *
 * A plain mutable holder rather than store state: the sensor is read every
 * frame and must never trigger a React render.
 */
import type { LiveOrientation } from '@/features/live/useLiveOrientation'

export const gyroSource: { current: LiveOrientation | null } = { current: null }

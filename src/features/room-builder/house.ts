/**
 * Full house (Premium, `fullHouse`): several rooms designed as one home.
 *
 * A house is a small index — its rooms, in order, and the last whole-house
 * render — kept on this device under `framespace.houses`. Each room is an
 * ordinary builder scene under its own project id (`framespace.room.<id>`),
 * so it opens in the same editor, saves the same way and syncs like any
 * other room; the house only knows which rooms belong together.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { newProjectId } from '@/features/capture/store'
import { readScene, writeScene, type StoredScene } from '@/store/roomScene'

import { starterScene, type HouseRoomKind } from './sample'
import type { Scene } from './types'

export interface HouseRoom {
  /** The room's builder/project id. */
  id: string
  kind: HouseRoomKind
  /** User-facing name; empty = the kind's own label. */
  name: string
}

export interface HouseRenderRoom {
  roomId: string
  /** The saved project holding this room's renders, or null if it failed. */
  projectId: string | null
  error?: string
  /** Rooms with nothing placed are not sent. */
  skipped?: boolean
}

export interface HouseRender {
  at: string
  style: string
  rooms: HouseRenderRoom[]
}

export interface House {
  id: string
  title: string
  style: string
  rooms: HouseRoom[]
  createdAt: string
  updatedAt: string
  lastRender: HouseRender | null
}

interface HouseState {
  houses: House[]
  create: (title: string) => House
  rename: (id: string, title: string) => void
  setStyle: (id: string, style: string) => void
  addRoom: (id: string, kind: HouseRoomKind) => HouseRoom | null
  renameRoom: (id: string, roomId: string, name: string) => void
  removeRoom: (id: string, roomId: string) => void
  moveRoom: (id: string, roomId: string, by: -1 | 1) => void
  setLastRender: (id: string, render: HouseRender) => void
  remove: (id: string) => void
}

export function newHouseId(): string {
  return `house_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

const now = () => new Date().toISOString()

/** The environment every new room inherits: the house's first room's. */
function houseEnvironment(house: House): Scene['environment'] | undefined {
  const first = house.rooms[0] ? readScene(house.rooms[0].id) : null
  return (first as Partial<Scene> | null)?.environment
}

export const useHouses = create<HouseState>()(
  persist(
    (set, get) => {
      const update = (id: string, fn: (house: House) => House) =>
        set({ houses: get().houses.map((h) => (h.id === id ? { ...fn(h), updatedAt: now() } : h)) })

      return {
        houses: [],
        create: (title) => {
          const house: House = {
            id: newHouseId(),
            title,
            style: 'Japandi',
            rooms: [],
            createdAt: now(),
            updatedAt: now(),
            lastRender: null,
          }
          set({ houses: [house, ...get().houses].slice(0, 24) })
          return house
        },
        rename: (id, title) => update(id, (h) => ({ ...h, title: title.slice(0, 60) })),
        setStyle: (id, style) => update(id, (h) => ({ ...h, style })),
        addRoom: (id, kind) => {
          const house = get().houses.find((h) => h.id === id)
          if (!house || house.rooms.length >= 12) return null
          const room: HouseRoom = { id: newProjectId(), kind, name: '' }
          // Written up front so the overview can draw the room before it is opened.
          writeScene(room.id, starterScene(kind, houseEnvironment(house)) as unknown as StoredScene)
          update(id, (h) => ({ ...h, rooms: [...h.rooms, room] }))
          return room
        },
        renameRoom: (id, roomId, name) =>
          update(id, (h) => ({
            ...h,
            rooms: h.rooms.map((r) => (r.id === roomId ? { ...r, name: name.slice(0, 40) } : r)),
          })),
        removeRoom: (id, roomId) =>
          update(id, (h) => ({ ...h, rooms: h.rooms.filter((r) => r.id !== roomId) })),
        moveRoom: (id, roomId, by) =>
          update(id, (h) => {
            const rooms = [...h.rooms]
            const i = rooms.findIndex((r) => r.id === roomId)
            const j = i + by
            if (i < 0 || j < 0 || j >= rooms.length) return h
            ;[rooms[i], rooms[j]] = [rooms[j], rooms[i]]
            return { ...h, rooms }
          }),
        setLastRender: (id, render) => update(id, (h) => ({ ...h, lastRender: render })),
        remove: (id) => set({ houses: get().houses.filter((h) => h.id !== id) }),
      }
    },
    { name: 'framespace.houses', version: 1 }
  )
)

export function useHouse(id: string | undefined): House | null {
  return useHouses((s) => s.houses.find((h) => h.id === id) ?? null)
}

import { DEFAULT_PROFILE_ID, sanitizeProfile } from "./check/profiles"
import type { Profile } from "./check/types"

const CUSTOM_KEY = "normokontrol.customProfiles.v1"
const SELECTED_KEY = "normokontrol.selectedProfile.v1"
const EMPTY_CUSTOM = "[]"

const listeners = new Set<() => void>()

export function subscribeProfiles(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function emitProfiles() {
  for (const listener of listeners) listener()
}

export function readCustomRaw(): string {
  if (typeof window === "undefined") return EMPTY_CUSTOM
  try {
    return window.localStorage.getItem(CUSTOM_KEY) ?? EMPTY_CUSTOM
  } catch {
    return EMPTY_CUSTOM
  }
}

export function readSelectedRaw(): string {
  if (typeof window === "undefined") return DEFAULT_PROFILE_ID
  try {
    return window.localStorage.getItem(SELECTED_KEY) ?? DEFAULT_PROFILE_ID
  } catch {
    return DEFAULT_PROFILE_ID
  }
}

export function serverCustomRaw(): string {
  return EMPTY_CUSTOM
}

export function serverSelectedRaw(): string {
  return DEFAULT_PROFILE_ID
}

export function parseCustomProfiles(raw: string): Profile[] {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((item) => sanitizeProfile(item))
      .filter((item): item is Profile => item !== null)
      .slice(0, 20)
  } catch {
    return []
  }
}

export function saveCustomProfiles(profiles: Profile[]) {
  window.localStorage.setItem(CUSTOM_KEY, JSON.stringify(profiles.slice(0, 20)))
  emitProfiles()
}

export function saveSelectedProfileId(id: string) {
  window.localStorage.setItem(SELECTED_KEY, id)
  emitProfiles()
}

export function saveProfileState(profiles: Profile[], selectedId: string) {
  window.localStorage.setItem(CUSTOM_KEY, JSON.stringify(profiles.slice(0, 20)))
  window.localStorage.setItem(SELECTED_KEY, selectedId)
  emitProfiles()
}

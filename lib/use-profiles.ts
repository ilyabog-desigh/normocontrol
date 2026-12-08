"use client"

import { useMemo, useSyncExternalStore } from "react"
import { BUILTIN_PROFILES, DEFAULT_PROFILE_ID, KAFEDRA_PROFILE } from "./check/profiles"
import type { Profile } from "./check/types"
import {
  parseCustomProfiles,
  readCustomRaw,
  readSelectedRaw,
  saveProfileState,
  saveSelectedProfileId,
  serverCustomRaw,
  serverSelectedRaw,
  subscribeProfiles,
} from "./profile-storage"

export function useProfiles() {
  const customRaw = useSyncExternalStore(subscribeProfiles, readCustomRaw, serverCustomRaw)
  const selectedRaw = useSyncExternalStore(subscribeProfiles, readSelectedRaw, serverSelectedRaw)
  const custom = useMemo(() => parseCustomProfiles(customRaw), [customRaw])
  const profiles = useMemo(() => [...BUILTIN_PROFILES, ...custom], [custom])
  const selectedId = profiles.some((profile) => profile.id === selectedRaw) ? selectedRaw : DEFAULT_PROFILE_ID
  const selected = profiles.find((profile) => profile.id === selectedId) ?? KAFEDRA_PROFILE

  const setSelectedId = (id: string) => {
    saveSelectedProfileId(id)
  }

  const upsert = (profile: Profile) => {
    const next = custom.some((item) => item.id === profile.id)
      ? custom.map((item) => (item.id === profile.id ? profile : item))
      : [...custom, { ...profile, builtin: false }].slice(0, 20)
    saveProfileState(next, profile.id)
  }

  const remove = (id: string) => {
    const next = custom.filter((profile) => profile.id !== id)
    saveProfileState(next, selectedId === id ? DEFAULT_PROFILE_ID : selectedId)
  }

  return { profiles, selected, selectedId, setSelectedId, upsert, remove }
}

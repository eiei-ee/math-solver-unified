import { create } from 'zustand'
import type { PublicSettings, SettingsUpdate } from '../../shared/contracts'

interface SettingsStore extends PublicSettings {
  loaded: boolean
  loadError: string | null
  load: () => Promise<void>
  save: (update: SettingsUpdate) => Promise<void>
}

const defaults: PublicSettings = {
  provider: 'deepseek',
  model: 'deepseek-chat',
  temperature: 0.7,
  useRag: true,
  apiKeyConfigured: false,
  keyStorage: 'session'
}

export const useSettingsStore = create<SettingsStore>((set) => ({
  ...defaults,
  loaded: false,
  loadError: null,

  load: async () => {
    try {
      const settings = await window.electronAPI.getSettings()
      set({ ...settings, loaded: true, loadError: null })
    } catch (error) {
      set({ loaded: true, loadError: error instanceof Error ? error.message : '读取设置失败' })
    }
  },

  save: async (update) => {
    const settings = await window.electronAPI.setSettings(update)
    set({ ...settings, loaded: true, loadError: null })
  }
}))

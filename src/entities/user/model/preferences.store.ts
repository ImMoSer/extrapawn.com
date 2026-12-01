import { useAuthStore } from './auth.store'
import { applyThemeStyle } from '../config/theme.config'
import { apiClient } from '@/shared/api/client'
import { changeLang } from '@/shared/config/i18n'
import logger from '@/shared/lib/logger'
import { registerVolumeProvider } from '@/shared/lib/sound'
import {
  AVAILABLE_ENGINES,
  CRASHTEST_ENGINES,
  type CrashtestEngineId,
  type EngineId,
} from '@/shared/types/api.types'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

const LOCAL_STORAGE_KEY = 'user_preferences_backup_v1'
const LEGACY_COACH_STORAGE_KEY = 'extrapawn_coach_settings'

export interface ThemePreferences {
  board: string
  pieces: string
  animationDuration: number
}

export interface EnginePreferences {
  useServerCoach: boolean
  depth: number
  multipv: number
}

export interface AudioPreferences {
  boardVolume: number
}

export const ENDGAME_AUTOMAT_MODES = ['unknown', 'on', 'off'] as const
export type EndgameAutomatMode = (typeof ENDGAME_AUTOMAT_MODES)[number]

export interface GameplayPreferences {
  language: 'en' | 'de' | 'ru'
  botEngine: string
  global_crashtest: boolean
  crashtestEngine: CrashtestEngineId
  endgameAutomat: EndgameAutomatMode
}

export const GAMEPLAY_TIMING_STEPS = [100, 250, 500, 750, 1000] as const
export type GameplayTimingMs = (typeof GAMEPLAY_TIMING_STEPS)[number]

export interface DelayPreferences {
  initialBotDelayMs: number
  botDelayMs: number
  nextPuzzleDelayMs: number
  restartDelayMs: number
  crashtestDelayMs: number
  automatDelayMs: number
}

export interface PuzzlePreferences {
  autoNext: boolean
}

export interface AnalysisPreferences {
  multiPv: number
  searchTime: number
  showArrows: boolean
}

export interface CoachVisualLayersPreferences {
  lastMoveNag: boolean
  candidateArrow: boolean
  tacticalPlans: boolean
}

export interface CoachPreferences {
  showVisuals: boolean
  visualLayers: CoachVisualLayersPreferences
}

export interface UserPreferencesDto {
  theme: ThemePreferences
  engine: EnginePreferences
  audio: AudioPreferences
  gameplay: GameplayPreferences
  delays: DelayPreferences
  puzzle: PuzzlePreferences
  analysis: AnalysisPreferences
  coach: CoachPreferences
}

export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P]
}

export const DEFAULT_USER_PREFERENCES: UserPreferencesDto = {
  theme: {
    board: 'wood4',
    pieces: 'alpha',
    animationDuration: 100,
  },
  engine: {
    useServerCoach: true,
    depth: 12,
    multipv: 5,
  },
  audio: {
    boardVolume: 1.0,
  },
  gameplay: {
    language: 'en',
    botEngine: 'mozero',
    global_crashtest: false,
    crashtestEngine: 'stockfish',
    endgameAutomat: 'unknown',
  },
  delays: {
    initialBotDelayMs: 500,
    botDelayMs: 100,
    nextPuzzleDelayMs: 500,
    restartDelayMs: 500,
    crashtestDelayMs: 100,
    automatDelayMs: 500,
  },
  puzzle: {
    autoNext: true,
  },
  analysis: {
    multiPv: 3,
    searchTime: 5,
    showArrows: true,
  },
  coach: {
    showVisuals: true,
    visualLayers: {
      lastMoveNag: true,
      candidateArrow: true,
      tacticalPlans: true,
    },
  },
}

export function normalizeEndgameAutomatMode(value: unknown): EndgameAutomatMode {
  if (value === 'unknown' || value === 'on' || value === 'off') {
    return value
  }
  return DEFAULT_USER_PREFERENCES.gameplay.endgameAutomat
}

export function normalizeGameplayTimingMs(
  value: unknown,
  fallback: GameplayTimingMs,
): GameplayTimingMs {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback
  }
  let closest: GameplayTimingMs = GAMEPLAY_TIMING_STEPS[0]
  let minDiff = Math.abs(value - closest)
  for (const step of GAMEPLAY_TIMING_STEPS) {
    const diff = Math.abs(value - step)
    if (diff < minDiff) {
      minDiff = diff
      closest = step
    }
  }
  return closest
}

function deepMerge<T extends object>(target: T, source: DeepPartial<T>): T {
  const result = { ...target }
  for (const key of Object.keys(source) as Array<keyof T>) {
    const val = source[key]
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      result[key] = deepMerge(
        (result[key] || {}) as Record<string, unknown>,
        val as DeepPartial<Record<string, unknown>>,
      ) as T[keyof T]
    } else if (val !== undefined) {
      result[key] = val as T[keyof T]
    }
  }
  return result
}

export const usePreferencesStore = defineStore('preferences', () => {
  const authStore = useAuthStore()
  const rawPreferences = ref<UserPreferencesDto>({ ...DEFAULT_USER_PREFERENCES })

  const isDeveloper = computed(() => authStore.isDeveloper)

  const preferences = computed<UserPreferencesDto>({
    get: () => {
      if (!isDeveloper.value) {
        const safeGameplay: GameplayPreferences = {
          ...rawPreferences.value.gameplay,
          global_crashtest: false,
        }
        Object.defineProperty(safeGameplay, 'global_crashtest', {
          get: () => false,
          set: () => {},
          enumerable: true,
        })
        return {
          ...rawPreferences.value,
          gameplay: safeGameplay,
          delays: {
            initialBotDelayMs: 500,
            botDelayMs: rawPreferences.value.delays.botDelayMs,
            nextPuzzleDelayMs: rawPreferences.value.delays.nextPuzzleDelayMs,
            restartDelayMs: 500,
            crashtestDelayMs: 100,
            automatDelayMs: rawPreferences.value.delays.automatDelayMs,
          },
        }
      }
      if (rawPreferences.value.gameplay.global_crashtest) {
        const speed = rawPreferences.value.delays.crashtestDelayMs
        return {
          ...rawPreferences.value,
          delays: {
            initialBotDelayMs: speed,
            botDelayMs: speed,
            nextPuzzleDelayMs: rawPreferences.value.delays.nextPuzzleDelayMs,
            restartDelayMs: speed,
            crashtestDelayMs: speed,
            automatDelayMs: rawPreferences.value.delays.automatDelayMs,
          },
        }
      }
      return rawPreferences.value
    },
    set: (val) => {
      rawPreferences.value = val
    },
  })

  const isLoaded = ref(false)

  registerVolumeProvider({
    getVolume: () => preferences.value.audio.boardVolume,
    setVolume: (vol) => updatePreferences({ audio: { boardVolume: vol } }),
  })

  let saveTimeout: number | null = null

  function loadLocal(): UserPreferencesDto {
    let merged = { ...DEFAULT_USER_PREFERENCES }
    try {
      const backup = localStorage.getItem(LOCAL_STORAGE_KEY)
      if (backup) {
        const parsed = JSON.parse(backup)
        merged = deepMerge(merged, parsed)
      }
      if (!CRASHTEST_ENGINES.includes(merged.gameplay.crashtestEngine)) {
        merged.gameplay.crashtestEngine = 'stockfish'
      }
      merged.theme.animationDuration = normalizeGameplayTimingMs(
        merged.theme.animationDuration,
        DEFAULT_USER_PREFERENCES.theme.animationDuration as GameplayTimingMs,
      )
      merged.gameplay.endgameAutomat = normalizeEndgameAutomatMode(merged.gameplay.endgameAutomat)
      merged.delays.botDelayMs = normalizeGameplayTimingMs(
        merged.delays.botDelayMs,
        DEFAULT_USER_PREFERENCES.delays.botDelayMs as GameplayTimingMs,
      )
      merged.delays.nextPuzzleDelayMs = normalizeGameplayTimingMs(
        merged.delays.nextPuzzleDelayMs,
        DEFAULT_USER_PREFERENCES.delays.nextPuzzleDelayMs as GameplayTimingMs,
      )
      merged.delays.crashtestDelayMs = normalizeGameplayTimingMs(
        merged.delays.crashtestDelayMs,
        DEFAULT_USER_PREFERENCES.delays.crashtestDelayMs as GameplayTimingMs,
      )
      merged.delays.automatDelayMs = normalizeGameplayTimingMs(
        merged.delays.automatDelayMs,
        DEFAULT_USER_PREFERENCES.delays.automatDelayMs as GameplayTimingMs,
      )
      // Migrate legacy coach settings if present
      const legacyCoach = localStorage.getItem(LEGACY_COACH_STORAGE_KEY)
      if (legacyCoach) {
        const parsedCoach = JSON.parse(legacyCoach)
        merged = deepMerge(merged, { coach: parsedCoach })
        localStorage.removeItem(LEGACY_COACH_STORAGE_KEY)
      }
    } catch (err) {
      logger.error('[PreferencesStore] Failed to parse local preferences:', err)
    }
    return merged
  }

  function saveLocal() {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(rawPreferences.value))
    } catch (err) {
      logger.error('[PreferencesStore] Failed to save local preferences:', err)
    }
  }

  async function fetchBackend() {
    if (!authStore.isAuthenticated || !authStore.isClubMember) {
      return
    }
    try {
      const rawBackendPrefs = await apiClient<UserPreferencesDto>('/users/me/preferences')

      const mappedPrefs: DeepPartial<UserPreferencesDto> = {
        theme: {
          board: rawBackendPrefs.theme?.board ?? DEFAULT_USER_PREFERENCES.theme.board,
          pieces: rawBackendPrefs.theme?.pieces ?? DEFAULT_USER_PREFERENCES.theme.pieces,
          animationDuration: normalizeGameplayTimingMs(
            rawBackendPrefs.theme?.animationDuration ?? rawPreferences.value.theme.animationDuration,
            DEFAULT_USER_PREFERENCES.theme.animationDuration as GameplayTimingMs,
          ),
        },
        engine: rawBackendPrefs.engine,
        audio: rawBackendPrefs.audio,
        gameplay: {
          language:
            rawBackendPrefs.gameplay?.language ?? DEFAULT_USER_PREFERENCES.gameplay.language,
          botEngine:
            rawBackendPrefs.gameplay?.botEngine ?? DEFAULT_USER_PREFERENCES.gameplay.botEngine,
          global_crashtest: isDeveloper.value
            ? (rawBackendPrefs.gameplay?.global_crashtest ??
              DEFAULT_USER_PREFERENCES.gameplay.global_crashtest)
            : false,
          crashtestEngine:
            rawBackendPrefs.gameplay?.crashtestEngine &&
            CRASHTEST_ENGINES.includes(rawBackendPrefs.gameplay.crashtestEngine)
              ? rawBackendPrefs.gameplay.crashtestEngine
              : DEFAULT_USER_PREFERENCES.gameplay.crashtestEngine,
          endgameAutomat: normalizeEndgameAutomatMode(
            rawBackendPrefs.gameplay?.endgameAutomat ??
              rawPreferences.value.gameplay.endgameAutomat,
          ),
        },
        delays: {
          initialBotDelayMs:
            rawBackendPrefs.delays?.initialBotDelayMs ??
            DEFAULT_USER_PREFERENCES.delays.initialBotDelayMs,
          botDelayMs: normalizeGameplayTimingMs(
            rawBackendPrefs.delays?.botDelayMs ?? rawPreferences.value.delays.botDelayMs,
            DEFAULT_USER_PREFERENCES.delays.botDelayMs as GameplayTimingMs,
          ),
          nextPuzzleDelayMs: normalizeGameplayTimingMs(
            rawBackendPrefs.delays?.nextPuzzleDelayMs ??
              rawPreferences.value.delays.nextPuzzleDelayMs,
            DEFAULT_USER_PREFERENCES.delays.nextPuzzleDelayMs as GameplayTimingMs,
          ),
          restartDelayMs:
            rawBackendPrefs.delays?.restartDelayMs ??
            DEFAULT_USER_PREFERENCES.delays.restartDelayMs,
          crashtestDelayMs: normalizeGameplayTimingMs(
            rawBackendPrefs.delays?.crashtestDelayMs ??
              rawPreferences.value.delays.crashtestDelayMs,
            DEFAULT_USER_PREFERENCES.delays.crashtestDelayMs as GameplayTimingMs,
          ),
          automatDelayMs: normalizeGameplayTimingMs(
            rawBackendPrefs.delays?.automatDelayMs ?? rawPreferences.value.delays.automatDelayMs,
            DEFAULT_USER_PREFERENCES.delays.automatDelayMs as GameplayTimingMs,
          ),
        },
        puzzle: {
          autoNext: rawBackendPrefs.puzzle?.autoNext ?? DEFAULT_USER_PREFERENCES.puzzle.autoNext,
        },
        analysis: {
          multiPv: rawBackendPrefs.analysis?.multiPv ?? DEFAULT_USER_PREFERENCES.analysis.multiPv,
          searchTime:
            rawBackendPrefs.analysis?.searchTime ?? DEFAULT_USER_PREFERENCES.analysis.searchTime,
          showArrows:
            rawBackendPrefs.analysis?.showArrows ?? DEFAULT_USER_PREFERENCES.analysis.showArrows,
        },
        coach: rawBackendPrefs.coach,
      }

      rawPreferences.value = deepMerge(rawPreferences.value, mappedPrefs)
      if (rawPreferences.value.gameplay.language) {
        changeLang(rawPreferences.value.gameplay.language)
      }
      saveLocal()
      logger.info('[PreferencesStore] Preferences loaded from backend.')
    } catch (err) {
      logger.error('[PreferencesStore] Error loading preferences from backend:', err)
    }
  }

  async function updatePreferences(updateDto: DeepPartial<UserPreferencesDto>) {
    rawPreferences.value = deepMerge(rawPreferences.value, updateDto)
    saveLocal()

    const hasBackendFields = Boolean(
      updateDto.theme ||
        updateDto.engine ||
        updateDto.audio ||
        updateDto.gameplay ||
        updateDto.delays ||
        updateDto.puzzle ||
        updateDto.analysis ||
        updateDto.coach,
    )

    if (authStore.isAuthenticated && authStore.isClubMember && hasBackendFields) {
      if (saveTimeout) {
        window.clearTimeout(saveTimeout)
      }
      saveTimeout = window.setTimeout(async () => {
        try {
          const current = rawPreferences.value
          const backendDto: DeepPartial<UserPreferencesDto> = {
            theme: current.theme,
            engine: current.engine,
            audio: current.audio,
            gameplay: {
              language: current.gameplay.language,
              botEngine: current.gameplay.botEngine,
              global_crashtest: isDeveloper.value ? current.gameplay.global_crashtest : false,
              crashtestEngine: current.gameplay.crashtestEngine,
              endgameAutomat: current.gameplay.endgameAutomat,
            },
            delays: {
              initialBotDelayMs: current.delays.initialBotDelayMs,
              botDelayMs: current.delays.botDelayMs,
              nextPuzzleDelayMs: current.delays.nextPuzzleDelayMs,
              restartDelayMs: current.delays.restartDelayMs,
              crashtestDelayMs: current.delays.crashtestDelayMs,
              automatDelayMs: current.delays.automatDelayMs,
            },
            puzzle: current.puzzle,
            analysis: {
              multiPv: current.analysis.multiPv,
              searchTime: current.analysis.searchTime,
              showArrows: current.analysis.showArrows,
            },
            coach: current.coach,
          }

          await apiClient<UserPreferencesDto>('/users/me/preferences', {
            method: 'PATCH',
            body: JSON.stringify(backendDto),
          })
          logger.info('[PreferencesStore] Preferences successfully updated on backend.')
        } catch (err) {
          logger.error('[PreferencesStore] Failed to update preferences on backend:', err)
        }
      }, 500)
    }
  }

  async function initialize() {
    preferences.value = loadLocal()
    if (authStore.isAuthenticated && authStore.isClubMember) {
      await fetchBackend()
    }
    isLoaded.value = true
  }

  watch(
    () => authStore.isAuthenticated && authStore.isClubMember,
    async (canSyncBackend) => {
      if (canSyncBackend && isLoaded.value) {
        await fetchBackend()
      } else if (!authStore.isAuthenticated) {
        preferences.value = loadLocal()
      }
    },
  )

  watch(
    () => [preferences.value.theme.board, preferences.value.theme.pieces],
    ([board, pieces]) => {
      if (board && pieces) {
        applyThemeStyle(board as string, pieces as string)
      }
    },
    { immediate: true },
  )

  const selectedBotEngine = computed<EngineId>(() => {
    const current = preferences.value.gameplay.botEngine as EngineId
    return current && AVAILABLE_ENGINES.includes(current) ? current : 'mozero'
  })

  async function setBotEngine(engineId: EngineId) {
    await updatePreferences({ gameplay: { botEngine: engineId } })
  }

  return {
    preferences,
    rawPreferences,
    isLoaded,
    initialize,
    updatePreferences,
    selectedBotEngine,
    setBotEngine,
  }
})


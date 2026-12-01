<script setup lang="ts">
import { useAuthStore } from '@/entities/user'
import { changeLang } from '@/shared/config/i18n'
import { isDarkMode, toggleColorMode } from '@/shared/theme/tokens'
import {
  ArrowForwardOutline,
  MoonOutline,
  RefreshOutline,
  SunnyOutline,
} from '@vicons/ionicons5'
import { NIcon } from 'naive-ui'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const { t, locale } = useI18n({ useScope: 'global' })
const authStore = useAuthStore()

const isChecking = ref(false)
const checkStatus = ref<'idle' | 'pending' | 'error'>('idle')
const showDeleteConfirm = ref(false)
const isDeleting = ref(false)
const deleteError = ref<string | null>(null)
const nowMs = ref(Date.now())

let clockTimer: number | null = null

onMounted(() => {
  clockTimer = window.setInterval(() => {
    nowMs.value = Date.now()
  }, 30_000)
})

onUnmounted(() => {
  if (clockTimer !== null) {
    window.clearInterval(clockTimer)
    clockTimer = null
  }
})

const username = computed(() => authStore.userProfile?.username || authStore.userProfile?.id || '')

const nextSyncMinutes = computed<number | null>(() => {
  const nextAt = authStore.clubNextSyncAt
  if (!nextAt || nextAt <= nowMs.value) return null
  return Math.max(1, Math.ceil((nextAt - nowMs.value) / 60_000))
})

async function handleCheckAccess(): Promise<void> {
  if (isChecking.value) return
  isChecking.value = true
  checkStatus.value = 'idle'
  try {
    const granted = await authStore.recheckClubStatus()
    nowMs.value = Date.now()
    if (granted) {
      window.location.reload()
      return
    }
    checkStatus.value = authStore.error ? 'error' : 'pending'
  } finally {
    isChecking.value = false
  }
}

async function handleLogout(): Promise<void> {
  await authStore.logout()
}

async function handleDeleteAccount(): Promise<void> {
  if (isDeleting.value) return
  isDeleting.value = true
  deleteError.value = null
  try {
    await authStore.startAccountDeletion()
  } catch (err: unknown) {
    deleteError.value =
      err instanceof Error ? err.message : t('pages.clubGate.deleteErrorStatus')
    isDeleting.value = false
  }
}
</script>

<template>
  <div
    class="fixed inset-0 z-9999 flex items-center justify-center overflow-y-auto bg-canvas p-4 font-display text-text-primary"
  >
    <div
      class="flex w-[92%] max-w-[460px] flex-col items-center rounded-xl border border-border bg-surface p-6 text-center shadow-lg sm:p-7"
    >
      <div class="mb-4 flex w-full items-center justify-between">
        <div class="flex items-center gap-2.5">
          <img
            src="/webp/extra_pawn_black.webp"
            alt="EXTRAPAWN"
            width="32"
            height="32"
            class="h-8 w-8 object-contain"
          />
          <span class="brand-text m-0 text-lg">EXTRAPAWN</span>
        </div>

        <div class="flex items-center gap-2">
          <span
            v-if="username"
            class="rounded-sm border border-border bg-elevated px-2 py-0.5 font-condensed text-xs text-text-secondary"
          >
            @{{ username }}
          </span>
          <button
            type="button"
            class="flex cursor-pointer items-center justify-center rounded-md border border-border bg-elevated p-1.5 text-text-secondary transition-colors hover:border-border-hover hover:text-text-primary"
            :title="isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'"
            :aria-label="isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'"
            @click="toggleColorMode"
          >
            <NIcon class="text-base">
              <SunnyOutline v-if="isDarkMode" />
              <MoonOutline v-else />
            </NIcon>
          </button>
        </div>
      </div>

      <h1 class="mb-2 font-display text-xl font-semibold text-text-primary">
        {{ t('pages.clubGate.title') }}
      </h1>
      <p class="mb-2 text-sm leading-relaxed text-text-primary">
        {{ t('pages.clubGate.subtitle') }}
      </p>
      <p class="mb-4 text-xs leading-relaxed text-text-secondary">
        {{ t('pages.clubGate.reviewInfo') }}
      </p>

      <div
        v-if="nextSyncMinutes !== null"
        class="mb-4 w-full rounded-md border border-border bg-elevated/60 px-3 py-2 font-condensed text-xs text-text-secondary"
      >
        {{ t('pages.clubGate.nextSyncMinutes', { minutes: nextSyncMinutes }) }}
      </div>

      <div
        v-if="checkStatus === 'pending'"
        role="status"
        class="mb-4 w-full rounded-md border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-left text-xs leading-relaxed text-warning"
      >
        {{ t('pages.clubGate.stillPendingStatus') }}
      </div>
      <div
        v-else-if="checkStatus === 'error'"
        role="alert"
        class="mb-4 w-full rounded-md border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-left text-xs leading-relaxed text-danger"
      >
        {{ t('pages.clubGate.checkErrorStatus') }}
      </div>

      <div class="mb-5 grid w-full grid-cols-2 gap-2.5">
        <a
          href="https://lichess.org/team/xtrapawn"
          target="_blank"
          rel="noopener noreferrer"
          class="flex min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-md bg-brand px-3 py-2.5 text-sm font-medium text-on-brand no-underline transition-colors hover:bg-brand-deep"
        >
          <span class="truncate">{{ t('pages.clubGate.joinBtn') }}</span>
          <NIcon class="shrink-0 text-sm">
            <ArrowForwardOutline />
          </NIcon>
        </a>

        <button
          type="button"
          :disabled="isChecking"
          class="flex min-w-0 cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-md border border-border bg-elevated px-3 py-2.5 text-sm font-medium text-text-primary transition-colors hover:border-border-hover disabled:cursor-not-allowed disabled:opacity-60"
          @click="handleCheckAccess"
        >
          <NIcon class="shrink-0 text-sm">
            <RefreshOutline />
          </NIcon>
          <span class="truncate">
            {{ isChecking ? t('pages.clubGate.checkingBtn') : t('pages.clubGate.checkBtn') }}
          </span>
        </button>
      </div>

      <div class="mb-3 flex w-full items-center justify-between border-t border-border pt-4">
        <a
          href="https://club.extrapawn.com/xtrapawn/home"
          target="_blank"
          rel="noopener noreferrer"
          class="text-xs font-medium text-brand no-underline transition-colors hover:underline"
        >
          {{ t('pages.clubGate.clubHomepage') }}
        </a>

        <div class="flex items-center gap-1.5">
          <template v-for="(lang, idx) in ['en', 'ru', 'de'] as const" :key="lang">
            <span v-if="idx > 0" class="text-border">|</span>
            <button
              type="button"
              class="cursor-pointer rounded-sm border-0 bg-transparent px-2 py-0.5 text-xs font-medium transition-colors"
              :class="
                locale === lang
                  ? 'bg-elevated font-semibold text-text-primary'
                  : 'text-text-secondary hover:text-text-primary'
              "
              @click="changeLang(lang)"
            >
              {{ lang.toUpperCase() }}
            </button>
          </template>
        </div>

        <button
          type="button"
          class="min-w-0 cursor-pointer overflow-hidden rounded-sm border-0 bg-transparent px-2 py-0.5 text-xs font-medium text-text-secondary transition-colors hover:text-text-primary"
          @click="handleLogout"
        >
          <span class="truncate">{{ t('pages.clubGate.logoutBtn') }}</span>
        </button>
      </div>

      <div class="flex flex-wrap items-center justify-center gap-2.5 text-xs text-text-secondary">
        <a href="/about" class="text-text-secondary no-underline hover:text-brand">
          {{ t('shared.nav.about') }}
        </a>
        <span class="text-border">•</span>
        <a href="/legal#terms" class="text-text-secondary no-underline hover:text-brand">
          {{ t('legal.tabs.terms') }}
        </a>
        <span class="text-border">•</span>
        <a href="/legal#privacy" class="text-text-secondary no-underline hover:text-brand">
          {{ t('legal.tabs.privacy') }}
        </a>
        <span class="text-border">•</span>
        <button
          type="button"
          class="cursor-pointer border-0 bg-transparent p-0 text-xs text-danger/80 transition-colors hover:text-danger"
          @click="showDeleteConfirm = !showDeleteConfirm"
        >
          {{ t('pages.clubGate.deleteAccountTrigger') }}
        </button>
      </div>

      <div
        v-if="showDeleteConfirm"
        class="mt-3 w-full rounded-lg border border-danger/40 bg-danger/10 p-3 text-left"
      >
        <p class="mb-2.5 text-xs leading-relaxed text-text-primary">
          {{ t('pages.clubGate.deleteConfirmText') }}
        </p>
        <p v-if="deleteError" class="mb-2 text-xs text-danger">
          {{ deleteError }}
        </p>
        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            :disabled="isDeleting"
            class="flex min-w-0 cursor-pointer items-center justify-center overflow-hidden rounded-md border border-border bg-elevated px-2.5 py-1.5 text-xs font-medium text-text-primary"
            @click="showDeleteConfirm = false"
          >
            <span class="truncate">{{ t('pages.clubGate.deleteCancelBtn') }}</span>
          </button>
          <button
            type="button"
            :disabled="isDeleting"
            class="flex min-w-0 cursor-pointer items-center justify-center overflow-hidden rounded-md border-0 bg-danger px-2.5 py-1.5 text-xs font-medium text-on-brand disabled:opacity-60"
            @click="handleDeleteAccount"
          >
            <span class="truncate">{{ t('pages.clubGate.deleteConfirmBtn') }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

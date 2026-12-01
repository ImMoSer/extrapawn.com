// src/main.ts
import '@/assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'

import i18n from '@/shared/config/i18n'

// Basic checks for required APIs
const checkEnvironment = () => {
  const hasCacheApi = 'caches' in window
  const hasIndexedDb = typeof indexedDB !== 'undefined'

  return hasCacheApi && hasIndexedDb
}

async function boot() {
  // Phase 0: Environment Validation (Fastest Check)
  if (!checkEnvironment()) {
    throw new Error('Environment check failed: Cache API and IndexedDB are required.')
  }

  // Phase 0b: Wipe local user caches immediately after permanent account deletion redirect
  const initialSearchParams = new URLSearchParams(window.location.search)
  if (initialSearchParams.get('account_deleted') === '1') {
    localStorage.removeItem('user_profile')
    localStorage.removeItem('redirect_after_login')
    localStorage.removeItem('user_preferences_backup_v1')
    localStorage.removeItem('extrapawn_coach_settings')
    sessionStorage.removeItem('lichess_study_ready')
  }

  // Phase 1: Identity/Session Check (Prioritized)
  // We check Auth status BEFORE loading the rest of the app.
  const { useAuthStore, usePreferencesStore } = await import('@/entities/user')
  const pinia = createPinia()
  const authStore = useAuthStore(pinia)
  await authStore.initialize()

  // Branch A: User not logged in -> Show minimal Login Screen (except on public shareable routes)
  const isPublicShareRoute =
    /^\/legal\/?$/i.test(window.location.pathname) ||
    /^\/about\/?$/i.test(window.location.pathname) ||
    /^\/kursdiplom\/[^/]+/.test(window.location.pathname) ||
    /^\/user-cabinet\/mo3ep(?:\/(?:tactics|theory|practice|finishhim))?\/?$/i.test(
      window.location.pathname,
    )
  if (!authStore.isAuthenticated && !isPublicShareRoute) {
    // Save the current path to redirect back after login
    if (window.location.pathname !== '/' && window.location.pathname !== '/login') {
      localStorage.setItem(
        'redirect_after_login',
        window.location.pathname + window.location.search + window.location.hash,
      )
    }

    const LoginApp = (await import('./LoginApp.vue')).default
    const loginApp = createApp(LoginApp)
    loginApp.use(pinia)
    loginApp.use(i18n)
    loginApp.mount('#app')
    return
  }

  // Branch A2: Authenticated, but not a member of the xtrapawn Lichess club -> Show Club Gate
  if (authStore.isAuthenticated && !authStore.isClubMember && !isPublicShareRoute) {
    if (window.location.pathname !== '/' && window.location.pathname !== '/login') {
      localStorage.setItem(
        'redirect_after_login',
        window.location.pathname + window.location.search + window.location.hash,
      )
    }

    const ClubGateApp = (await import('./ClubGateApp.vue')).default
    const clubGateApp = createApp(ClubGateApp)
    clubGateApp.use(pinia)
    clubGateApp.use(i18n)
    clubGateApp.mount('#app')
    return
  }

  const preferencesStore = usePreferencesStore(pinia)
  await preferencesStore.initialize()

  // Branch B: User is logged in -> Load the full application
  // Phase 2: Application Assembly (Heavy Imports)
  const App = (await import('./App.vue')).default
  const router = (await import('./router')).default

  const app = createApp(App)
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        retry: 1,
        staleTime: 1000 * 60 * 5,
      },
    },
  })

  app.use(pinia)
  app.use(router)
  app.use(i18n)
  app.use(VueQueryPlugin, { queryClient })

  // Handle post-login redirects
  await router.isReady()
  if (authStore.isAuthenticated) {
    const redirectPath = localStorage.getItem('redirect_after_login')
    if (redirectPath) {
      localStorage.removeItem('redirect_after_login')
      if (redirectPath !== router.currentRoute.value.fullPath) {
        await router.push(redirectPath)
      }
    }
  }

  // Phase 3: Mount Main App (Cabinet)
  app.mount('#app')
}

boot().catch(console.error)

<template>
  <div class="terminal-header">
    <a class="kerf-brand" href="/#/"><img :src="brandIcon" width="30" height="30" alt=""><span>{{ title }}</span></a>
    <nav v-if="route.path === '/'" class="kerf-sections">
      <button type="button" @click="jump('overview')">{{ t('kerfOverview') }}</button>
      <button type="button" @click="jump('nodes')">{{ t('kerfNodes') }}</button>
    </nav>
    <div class="terminal-header-controls">
      <button v-if="route.path === '/'" type="button" class="kerf-jump" @click="jump('nodes')">
        {{ t('kerfNodes') }} ↓
      </button>
      <div class="kerf-tools" ref="tools" @keydown.esc="closeTools">
        <button type="button" ref="menuButton" class="kerf-tools-button" :aria-label="t('appearance')"
          :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true">
            <circle cx="12" cy="12" r="8.25"/><path d="M12 4v16a8 8 0 0 0 0-16" fill="currentColor"/>
          </svg>
        </button>
        <div class="kerf-tools-menu" :class="{ open: menuOpen }">
          <div class="lang-select-wrapper">
            <svg class="lang-select-icon" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10"></circle>
              <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"></path>
              <path d="M2 12h20"></path>
            </svg>
            <select
              class="lang-select"
              :value="currentLang"
              :disabled="switching"
              :aria-label="t('language')"
              @change="handleLangSelect"
            >
              <option v-for="language in languages" :key="language.code" :value="language.code">
                {{ language.nativeLabel }}
              </option>
            </select>
            <svg class="lang-select-chevron" xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </div>
          <div class="theme-toggle-wrapper">
            <div class="theme-toggle">
              <button
                class="theme-btn"
                :class="{ active: currentTheme === 'auto' }"
                @click="switchTheme('auto', $event)"
                aria-label="Auto - Follow System"
              ><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-monitor"><rect width="20" height="14" x="2" y="3" rx="2"></rect><line x1="8" x2="16" y1="21" y2="21"></line><line x1="12" x2="12" y1="17" y2="21"></line></svg></button>
              <button
                class="theme-btn"
                :class="{ active: currentTheme === 'dark' }"
                @click="switchTheme('dark', $event)"
                aria-label="Dark Mode"
              ><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-moon"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path></svg></button>
              <button
                class="theme-btn"
                :class="{ active: currentTheme === 'light' }"
                @click="switchTheme('light', $event)"
                aria-label="Light Mode"
              ><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-sun"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path></svg></button>
            </div>
          </div>
          <div v-if="!isAdminPage" class="kerf-controls-slot" @click="menuOpen = false">
            <ThemeConfigButton />
          </div>
        </div>
      </div>
      <a v-if="isAdminPage" aria-label="Home" href="/#/" class="admin-link-header"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-home">
  <path d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-4 0a1 1 0 01-1-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 01-1 1h-2z"/>
</svg></a>
      <a v-else :href="adminHref" class="kerf-admin">{{ t('admin') }}</a>
    </div>
  </div>
</template>

<script setup>
import { computed, inject, ref, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { LANGUAGES, t, setLanguage, getLanguage } from '../utils/i18n'
import { useTheme } from '../composables/useTheme'
import ThemeConfigButton from './ThemeConfigButton.vue'
import { DEFAULT_SITE_TITLE } from '../utils/constants'
import { hasConfiguredApiBase } from '../utils/config'

defineProps({
  title: {
    type: String,
    default: DEFAULT_SITE_TITLE
  }
})

const brandIcon = inject('appConfig', {}).favicon || './files/logo.svg'
const { currentTheme, switchTheme } = useTheme()
const currentLang = ref(getLanguage())
const languages = LANGUAGES
const switching = ref(false)
const route = useRoute()
const tools = ref(null)
const menuButton = ref(null)
const menuOpen = ref(false)
const closeTools = () => {
  if (!menuOpen.value) return
  menuOpen.value = false
  menuButton.value?.focus()
}
const dismissTools = event => {
  if (menuOpen.value && !tools.value?.contains(event.target)) menuOpen.value = false
}
const jump = id => document.getElementById(id)?.scrollIntoView({ block: 'start' })
const isAdminPage = ref(route.path === '/admin')
const adminHref = computed(() => hasConfiguredApiBase() ? '/#/admin' : '/admin#/admin')

const handleLangSelect = async (event) => {
  const lang = event.target.value
  if (lang === currentLang.value) return
  switching.value = true
  const changed = await setLanguage(lang)
  switching.value = false
  if (!changed) {
    event.target.value = currentLang.value
  }
}

const handleLanguageChange = (e) => {
  currentLang.value = e.detail.lang
}

onMounted(() => {
  document.addEventListener('pointerdown', dismissTools)
  document.addEventListener('focusin', dismissTools)
  window.addEventListener('languageChanged', handleLanguageChange)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', dismissTools)
  document.removeEventListener('focusin', dismissTools)
  window.removeEventListener('languageChanged', handleLanguageChange)
})
</script>

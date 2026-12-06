<script setup>
import { computed, onBeforeUnmount, onServerPrefetch, ref } from 'vue'
import {
  buildForecastUrl,
  buildGeocodeUrl,
  describeWeather,
  formatTemperature,
  REFRESH_MS,
  TIMEOUT_MS,
} from './weather.js'

// storage 绑在卡片实例上：两张天气卡可以是两个城市
const props = defineProps({ ctx: { type: Object, required: true } })

const city = ref(null)
const snap = ref(null)
const note = ref('')
const busy = ref(false)
const editing = ref(false)
const draft = ref('')

const weather = computed(() => (snap.value ? describeWeather(snap.value.code) : null))
const temp = computed(() => (snap.value ? formatTemperature(snap.value.temperature) : '--'))
const tmax = computed(() =>
  snap.value && Number.isFinite(snap.value.tmax) ? formatTemperature(snap.value.tmax) : null
)
const tmin = computed(() =>
  snap.value && Number.isFinite(snap.value.tmin) ? formatTemperature(snap.value.tmin) : null
)

let disposed = false
let inflight = null

async function fetchJson(url) {
  const controller = new AbortController()
  inflight = controller
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
    if (inflight === controller) inflight = null
  }
}

const refresh = async () => {
  if (busy.value || !city.value) return
  busy.value = true
  try {
    const data = await fetchJson(buildForecastUrl(city.value.latitude, city.value.longitude))
    if (disposed) return
    const current = data.current ?? {}
    const daily = data.daily ?? {}
    const snapshot = {
      cityName: city.value.name,
      temperature: current.temperature_2m,
      code: current.weather_code,
      tmax: Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max[0] : undefined,
      tmin: Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min[0] : undefined,
      at: Date.now(),
    }
    if (typeof snapshot.temperature !== 'number') throw new Error('返回里没有温度')
    snap.value = snapshot
    note.value = ''
    props.ctx.services.storage
      .set('last', snapshot)
      .catch((err) => props.ctx.log.warn('保存天气快照失败', err))
  } catch (err) {
    if (disposed) return
    props.ctx.log.warn('取天气失败', err)
    note.value = snap.value ? '更新失败' : '取不到天气，检查网络后重试'
  } finally {
    if (!disposed) busy.value = false
  }
}

const submitCity = async () => {
  const name = draft.value.trim()
  if (!name || busy.value) return
  busy.value = true
  try {
    const data = await fetchJson(buildGeocodeUrl(name))
    if (disposed) return
    const hit = Array.isArray(data.results) ? data.results[0] : null
    if (!hit || typeof hit.latitude !== 'number') {
      note.value = '没找到这个城市'
      return
    }
    city.value = { name: hit.name ?? name, latitude: hit.latitude, longitude: hit.longitude }
    // 先落城市名：接下来的预报请求要是失败，卡片上也得知道问的是哪个城市
    props.ctx.services.storage
      .set('city', city.value)
      .catch((err) => props.ctx.log.warn('保存城市失败', err))
  } catch (err) {
    if (disposed) return
    props.ctx.log.warn('查城市失败', err)
    note.value = '查不到这个城市，检查网络后重试'
    return
  } finally {
    if (!disposed) busy.value = false
  }
  editing.value = false
  await refresh()
}

const editCity = () => {
  draft.value = city.value ? city.value.name : ''
  editing.value = true
}

const start = async () => {
  const savedCity = await props.ctx.services.storage.get('city').catch(() => undefined)
  const savedLast = await props.ctx.services.storage.get('last').catch(() => undefined)
  if (disposed) return
  if (savedLast && typeof savedLast.temperature === 'number') snap.value = savedLast
  if (savedCity && typeof savedCity.latitude === 'number') {
    city.value = savedCity
    await refresh()
  } else {
    editing.value = true
  }
}
// 客户端直接启动；SSR（测试渲染）走 serverPrefetch 等待异步启动完成再出 HTML
void start()
onServerPrefetch(() => start())

const timer = setInterval(() => {
  if (city.value) void refresh()
}, REFRESH_MS)

onBeforeUnmount(() => {
  disposed = true
  clearInterval(timer)
  if (inflight) inflight.abort()
})
</script>

<template>
  <div class="wx">
    <template v-if="editing">
      <div class="wx-form">
        <md-outlined-text-field
          aria-label="城市"
          :value="draft"
          placeholder="输入城市，例如 上海"
          @input="draft = $event.target.value"
          @keydown.enter="submitCity"
        ></md-outlined-text-field>
        <md-filled-button type="button" :disabled="busy" @click="submitCity">确定</md-filled-button>
        <md-text-button
          v-if="city"
          type="button"
          :disabled="busy"
          @click="editing = false"
        >
          取消
        </md-text-button>
      </div>
      <p v-if="note" class="wx-note">{{ note }}</p>
    </template>

    <template v-else>
      <div class="wx-top">
        <span class="wx-city" title="点击改城市" @click="editCity">{{ city?.name ?? '' }}</span>
        <svg class="wx-arrow" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21 3 L3.6 10.9 L11 13 L13.1 20.4 Z" />
        </svg>
        <md-icon-button
          class="wx-refresh"
          :class="{ 'wx-spin': busy }"
          aria-label="刷新"
          title="刷新"
          :disabled="busy"
          @click="refresh"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M20 12a8 8 0 1 1-2.3-5.6M20 3v4h-4"
              fill="none"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </md-icon-button>
      </div>

      <div class="wx-temp">{{ temp }}</div>

      <svg v-if="weather" class="wx-svg" viewBox="0 0 64 64" aria-hidden="true">
        <g v-if="weather.icon === 'sun'" stroke="currentColor" stroke-width="4" stroke-linecap="round">
          <line x1="32" y1="4" x2="32" y2="12" />
          <line x1="32" y1="52" x2="32" y2="60" />
          <line x1="4" y1="32" x2="12" y2="32" />
          <line x1="52" y1="32" x2="60" y2="32" />
          <line x1="12" y1="12" x2="18" y2="18" />
          <line x1="46" y1="46" x2="52" y2="52" />
          <line x1="52" y1="12" x2="46" y2="18" />
          <line x1="18" y1="46" x2="12" y2="52" />
          <circle cx="32" cy="32" r="12" fill="currentColor" stroke="none" />
        </g>
        <g v-else-if="weather.icon === 'cloud'" fill="currentColor">
          <circle cx="24" cy="36" r="11" />
          <circle cx="38" cy="30" r="14" />
          <circle cx="47" cy="38" r="9" />
          <rect x="24" y="36" width="23" height="11" />
        </g>
        <g v-else-if="weather.icon === 'fog'" stroke="currentColor" stroke-width="4" stroke-linecap="round">
          <line x1="12" y1="26" x2="52" y2="26" />
          <line x1="8" y1="36" x2="48" y2="36" />
          <line x1="16" y1="46" x2="56" y2="46" />
        </g>
        <g v-else-if="weather.icon === 'rain'" fill="currentColor">
          <circle cx="24" cy="28" r="11" />
          <circle cx="38" cy="22" r="14" />
          <circle cx="47" cy="30" r="9" />
          <rect x="24" y="28" width="23" height="11" />
          <g stroke="currentColor" stroke-width="4" stroke-linecap="round">
            <line x1="22" y1="46" x2="19" y2="54" />
            <line x1="32" y1="46" x2="29" y2="54" />
            <line x1="42" y1="46" x2="39" y2="54" />
          </g>
        </g>
        <g v-else-if="weather.icon === 'snow'" fill="currentColor">
          <circle cx="24" cy="28" r="11" />
          <circle cx="38" cy="22" r="14" />
          <circle cx="47" cy="30" r="9" />
          <rect x="24" y="28" width="23" height="11" />
          <circle cx="21" cy="50" r="3.4" />
          <circle cx="32" cy="54" r="3.4" />
          <circle cx="43" cy="50" r="3.4" />
        </g>
        <g v-else fill="currentColor">
          <circle cx="24" cy="26" r="11" />
          <circle cx="38" cy="20" r="14" />
          <circle cx="47" cy="28" r="9" />
          <rect x="24" y="26" width="23" height="11" />
          <path d="M32 40 L24 54 L31 54 L28 64 L40 48 L33 48 L37 40 Z" />
        </g>
      </svg>

      <div v-if="weather" class="wx-cond">{{ weather.label }}</div>

      <div class="wx-foot">
        <span v-if="tmax" class="wx-hl"><i class="wx-tag">最<br />高</i>{{ tmax }}</span>
        <span v-if="tmin" class="wx-hl"><i class="wx-tag">最<br />低</i>{{ tmin }}</span>
      </div>

      <p v-if="note" class="wx-note">{{ note }}</p>
    </template>
  </div>
</template>

// 天气：唯一联网的示例插件。城市由用户手输，坐标与上次快照都存在本实例的 storage 里，
// 所以重装插件、换档位都不会丢；断网时显示上次的数据而不是空卡。
// 宿主只读 main 这一个文件并用 blob import 加载，所以这里不 import 任何东西。

/** 每 30 分钟自动刷新一次 */
export const REFRESH_MS = 30 * 60 * 1000

/** 单个请求的超时：没有它，断网时卡片会一直停在"正在查" */
export const TIMEOUT_MS = 8000

const STYLE = `
.wx {
  display: flex; flex-direction: column; height: 100%; gap: 6px; box-sizing: border-box;
  color: var(--dp-color-on-surface); font-family: inherit;
}
.wx-head { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.wx-city { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wx-btn {
  border: 0; border-radius: 999px; padding: 2px 8px; font-size: 10px; cursor: pointer;
  background: var(--dp-color-surface-container-high); color: var(--dp-color-on-surface);
  font-family: inherit;
}
.wx-form { display: flex; gap: 6px; }
.wx-input {
  flex: 1; min-width: 0; border: 0; border-radius: 6px; padding: 4px 6px; font: inherit; font-size: 12px;
  background: var(--dp-color-surface-container-high); color: var(--dp-color-on-surface);
}
.wx-main { display: flex; align-items: center; gap: 8px; }
.wx-glyph { font-size: 30px; line-height: 1; }
.wx-temp { font-size: 26px; font-weight: 600; line-height: 1; font-variant-numeric: tabular-nums; }
.wx-label { font-size: 12px; color: var(--dp-color-on-surface-variant); }
.wx-meta { font-size: 11px; color: var(--dp-color-on-surface-variant); }
.wx-foot { margin: 0; font-size: 10px; color: var(--dp-color-on-surface-variant); }
`

const WEATHER_CODES = {
  0: { label: '晴', glyph: '☀' },
  1: { label: '多云', glyph: '⛅' },
  2: { label: '多云', glyph: '⛅' },
  3: { label: '阴', glyph: '☁' },
  45: { label: '雾', glyph: '≋' },
  48: { label: '雾凇', glyph: '≋' },
  51: { label: '毛毛雨', glyph: '☂' },
  53: { label: '毛毛雨', glyph: '☂' },
  55: { label: '毛毛雨', glyph: '☂' },
  56: { label: '冻毛毛雨', glyph: '☂' },
  57: { label: '冻毛毛雨', glyph: '☂' },
  61: { label: '雨', glyph: '☂' },
  63: { label: '雨', glyph: '☂' },
  65: { label: '大雨', glyph: '☂' },
  66: { label: '冻雨', glyph: '☂' },
  67: { label: '冻雨', glyph: '☂' },
  71: { label: '雪', glyph: '❄' },
  73: { label: '雪', glyph: '❄' },
  75: { label: '大雪', glyph: '❄' },
  77: { label: '雪粒', glyph: '❄' },
  80: { label: '阵雨', glyph: '☂' },
  81: { label: '阵雨', glyph: '☂' },
  82: { label: '强阵雨', glyph: '☂' },
  85: { label: '阵雪', glyph: '❄' },
  86: { label: '阵雪', glyph: '❄' },
  95: { label: '雷雨', glyph: '⚡' },
  96: { label: '雷雨冰雹', glyph: '⚡' },
  99: { label: '雷雨冰雹', glyph: '⚡' },
}

export function describeWeather(code) {
  return WEATHER_CODES[code] ?? { label: '未知', glyph: '?' }
}

/**
 * 两种状态各块是否可见。用显式开关而不是 `hidden` 属性：这几块自己写了
 * `display: flex`，作者样式会盖掉浏览器给 `[hidden]` 的 `display: none`。
 */
export function visibleBlocks(state) {
  if (state === 'form') return { head: false, form: true, main: false, meta: false }
  return { head: true, form: false, main: true, meta: true }
}

export function formatTemperature(celsius) {
  // -0 的字符串形式是 "0"，这里再兜一层，避免出现 "-0°"
  const rounded = Math.round(celsius)
  return `${rounded === 0 ? 0 : rounded}°`
}

export function buildGeocodeUrl(city) {
  return (
    'https://geocoding-api.open-meteo.com/v1/search?name=' +
    encodeURIComponent(city) +
    '&count=1&language=zh&format=json'
  )
}

export function buildForecastUrl(latitude, longitude) {
  return (
    'https://api.open-meteo.com/v1/forecast?' +
    `latitude=${latitude.toFixed(4)}&longitude=${longitude.toFixed(4)}` +
    '&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m' +
    '&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1'
  )
}

function clockLabel(timestamp) {
  const date = new Date(timestamp)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

const weatherCard = {
  mount(el, ctx) {
    const style = document.createElement('style')
    style.textContent = STYLE

    const wrap = document.createElement('div')
    wrap.className = 'wx'

    const head = document.createElement('div')
    head.className = 'wx-head'
    const cityText = document.createElement('span')
    cityText.className = 'wx-city'
    const editBtn = document.createElement('button')
    editBtn.type = 'button'
    editBtn.className = 'wx-btn'
    editBtn.textContent = '改城市'
    const refreshBtn = document.createElement('button')
    refreshBtn.type = 'button'
    refreshBtn.className = 'wx-btn'
    refreshBtn.textContent = '刷新'
    head.append(cityText, editBtn, refreshBtn)

    const form = document.createElement('div')
    form.className = 'wx-form'
    const input = document.createElement('input')
    input.className = 'wx-input'
    input.type = 'text'
    input.placeholder = '输入城市，例如 上海'
    const submitBtn = document.createElement('button')
    submitBtn.type = 'button'
    submitBtn.className = 'wx-btn'
    submitBtn.textContent = '确定'
    form.append(input, submitBtn)

    const main = document.createElement('div')
    main.className = 'wx-main'
    const glyphEl = document.createElement('span')
    glyphEl.className = 'wx-glyph'
    const tempEl = document.createElement('span')
    tempEl.className = 'wx-temp'
    const labelEl = document.createElement('span')
    labelEl.className = 'wx-label'
    main.append(glyphEl, tempEl, labelEl)

    const meta = document.createElement('div')
    meta.className = 'wx-meta'

    const foot = document.createElement('p')
    foot.className = 'wx-foot'

    wrap.append(head, form, main, meta, foot)
    el.append(style, wrap)

    // 城市与快照都按实例隔离：两张天气卡可以是两个城市
    let city = null
    let last = null
    let busy = false
    let disposed = false
    let inflight = null

    const setBusy = (value) => {
      busy = value
      refreshBtn.disabled = value
      submitBtn.disabled = value
    }

    const applyBlocks = (state) => {
      const visible = visibleBlocks(state)
      head.style.display = visible.head ? '' : 'none'
      form.style.display = visible.form ? '' : 'none'
      main.style.display = visible.main ? '' : 'none'
      meta.style.display = visible.meta ? '' : 'none'
    }

    const showForm = (message) => {
      applyBlocks('form')
      foot.textContent = message ?? ''
    }

    const showBody = (message) => {
      applyBlocks('body')
      foot.textContent = message ?? ''
    }

    const paint = (snapshot, note) => {
      const weather = describeWeather(snapshot.code)
      cityText.textContent = city ? city.name : ''
      glyphEl.textContent = weather.glyph
      tempEl.textContent = formatTemperature(snapshot.temperature)
      labelEl.textContent = weather.label
      const parts = []
      if (Number.isFinite(snapshot.tmax) && Number.isFinite(snapshot.tmin)) {
        parts.push(`${formatTemperature(snapshot.tmax)} / ${formatTemperature(snapshot.tmin)}`)
      }
      if (Number.isFinite(snapshot.humidity)) parts.push(`湿度 ${Math.round(snapshot.humidity)}%`)
      if (Number.isFinite(snapshot.wind)) parts.push(`风 ${Math.round(snapshot.wind)} km/h`)
      meta.textContent = parts.join(' · ')
      showBody(note ?? `更新于 ${clockLabel(snapshot.at)}`)
    }

    async function fetchJson(url) {
      const controller = new AbortController()
      inflight = controller
      const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS)
      try {
        const res = await fetch(url, { signal: controller.signal })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return await res.json()
      } finally {
        window.clearTimeout(timer)
        if (inflight === controller) inflight = null
      }
    }

    const refresh = async () => {
      if (busy || !city) return
      setBusy(true)
      foot.textContent = '正在查…'
      try {
        const data = await fetchJson(buildForecastUrl(city.latitude, city.longitude))
        if (disposed) return
        const current = data.current ?? {}
        const daily = data.daily ?? {}
        const snapshot = {
          cityName: city.name,
          temperature: current.temperature_2m,
          code: current.weather_code,
          humidity: current.relative_humidity_2m,
          wind: current.wind_speed_10m,
          tmax: Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max[0] : undefined,
          tmin: Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min[0] : undefined,
          at: Date.now(),
        }
        if (typeof snapshot.temperature !== 'number') throw new Error('返回里没有温度')
        last = snapshot
        paint(snapshot)
        ctx.services.storage
          .set('last', snapshot)
          .catch((err) => ctx.log.warn('保存天气快照失败', err))
      } catch (err) {
        if (disposed) return
        ctx.log.warn('取天气失败', err)
        if (last && last.cityName === city.name) paint(last, '更新失败')
        else showBody('取不到天气，检查网络后重试')
      } finally {
        if (!disposed) setBusy(false)
      }
    }

    const submitCity = async () => {
      const name = input.value.trim()
      if (!name || busy) return
      setBusy(true)
      foot.textContent = '正在查…'
      try {
        const data = await fetchJson(buildGeocodeUrl(name))
        if (disposed) return
        const hit = Array.isArray(data.results) ? data.results[0] : null
        if (!hit || typeof hit.latitude !== 'number') {
          foot.textContent = '没找到这个城市'
          return
        }
        city = {
          name: hit.name ?? name,
          latitude: hit.latitude,
          longitude: hit.longitude,
        }
        // 先落城市名：接下来的预报请求要是失败，卡片上也得知道问的是哪个城市
        cityText.textContent = city.name
        ctx.services.storage
          .set('city', city)
          .catch((err) => ctx.log.warn('保存城市失败', err))
      } catch (err) {
        if (disposed) return
        ctx.log.warn('查城市失败', err)
        foot.textContent = '查不到这个城市，检查网络后重试'
        return
      } finally {
        if (!disposed) setBusy(false)
      }
      await refresh()
    }

    const onRefresh = () => {
      void refresh()
    }
    const onSubmit = () => {
      void submitCity()
    }
    const onEditCity = () => {
      input.value = city ? city.name : ''
      showForm('')
      input.focus()
    }
    const onKeyDown = (event) => {
      if (event.key === 'Enter') void submitCity()
    }

    refreshBtn.addEventListener('click', onRefresh)
    editBtn.addEventListener('click', onEditCity)
    submitBtn.addEventListener('click', onSubmit)
    input.addEventListener('keydown', onKeyDown)

    const start = async () => {
      const savedCity = await ctx.services.storage.get('city').catch(() => undefined)
      const savedLast = await ctx.services.storage.get('last').catch(() => undefined)
      if (disposed) return
      if (savedLast && typeof savedLast.temperature === 'number') last = savedLast
      if (savedCity && typeof savedCity.latitude === 'number') {
        city = savedCity
        if (last && last.cityName === city.name) paint(last)
        else cityText.textContent = city.name
        await refresh()
      } else {
        showForm(last ? '' : '先填一个城市')
      }
    }
    void start()

    const timer = window.setInterval(() => {
      if (city) void refresh()
    }, REFRESH_MS)

    return () => {
      disposed = true
      window.clearInterval(timer)
      if (inflight) inflight.abort()
      refreshBtn.removeEventListener('click', onRefresh)
      editBtn.removeEventListener('click', onEditCity)
      submitBtn.removeEventListener('click', onSubmit)
      input.removeEventListener('keydown', onKeyDown)
    }
  },
}

export function activate(ctx) {
  ctx.registerCard('weather', weatherCard)
  ctx.log.info('天气已激活')
}

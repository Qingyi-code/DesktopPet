/** 每 30 分钟自动刷新一次 */
export const REFRESH_MS = 30 * 60 * 1000

/** 单个请求的超时：没有它，断网时卡片会一直停在"正在查" */
export const TIMEOUT_MS = 8000

/** open-meteo 的 weather_code → 中文文案 + 用哪种 SVG 图标 */
export const WEATHER_CODES = {
  0: { label: '晴', icon: 'sun' },
  1: { label: '大部多云', icon: 'cloud' },
  2: { label: '多云', icon: 'cloud' },
  3: { label: '阴', icon: 'cloud' },
  45: { label: '雾', icon: 'fog' },
  48: { label: '雾凇', icon: 'fog' },
  51: { label: '毛毛雨', icon: 'rain' },
  53: { label: '毛毛雨', icon: 'rain' },
  55: { label: '毛毛雨', icon: 'rain' },
  56: { label: '冻毛毛雨', icon: 'rain' },
  57: { label: '冻毛毛雨', icon: 'rain' },
  61: { label: '雨', icon: 'rain' },
  63: { label: '雨', icon: 'rain' },
  65: { label: '大雨', icon: 'rain' },
  66: { label: '冻雨', icon: 'rain' },
  67: { label: '冻雨', icon: 'rain' },
  71: { label: '雪', icon: 'snow' },
  73: { label: '雪', icon: 'snow' },
  75: { label: '大雪', icon: 'snow' },
  77: { label: '雪粒', icon: 'snow' },
  80: { label: '阵雨', icon: 'rain' },
  81: { label: '阵雨', icon: 'rain' },
  82: { label: '强阵雨', icon: 'rain' },
  85: { label: '阵雪', icon: 'snow' },
  86: { label: '阵雪', icon: 'snow' },
  95: { label: '雷雨', icon: 'storm' },
  96: { label: '雷雨冰雹', icon: 'storm' },
  99: { label: '雷雨冰雹', icon: 'storm' },
}

export function describeWeather(code) {
  return WEATHER_CODES[code] ?? { label: '未知', icon: 'cloud' }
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
    '&current=temperature_2m,weather_code' +
    '&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1'
  )
}

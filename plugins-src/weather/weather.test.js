import { describe, expect, it } from 'vitest'
import {
  buildForecastUrl,
  buildGeocodeUrl,
  describeWeather,
  formatTemperature,
  REFRESH_MS,
  TIMEOUT_MS,
} from './weather.js'

describe('天气插件（Vue 版）', () => {
  it('已知天气码给中文与图标名，未知码有兜底', () => {
    expect(describeWeather(0)).toEqual({ label: '晴', icon: 'sun' })
    expect(describeWeather(1)).toEqual({ label: '大部多云', icon: 'cloud' })
    expect(describeWeather(61)).toEqual({ label: '雨', icon: 'rain' })
    expect(describeWeather(95)).toEqual({ label: '雷雨', icon: 'storm' })
    expect(describeWeather(999)).toEqual({ label: '未知', icon: 'cloud' })
  })

  it('温度四舍五入且不出现 -0°', () => {
    expect(formatTemperature(21.6)).toBe('22°')
    expect(formatTemperature(-3.4)).toBe('-3°')
    expect(formatTemperature(-0.4)).toBe('0°')
  })

  it('地理编码地址带编码后的城市名', () => {
    expect(buildGeocodeUrl('上海')).toBe(
      'https://geocoding-api.open-meteo.com/v1/search?name=%E4%B8%8A%E6%B5%B7&count=1&language=zh&format=json'
    )
  })

  it('预报地址用四位小数坐标', () => {
    expect(buildForecastUrl(31.23044, 121.4737)).toBe(
      'https://api.open-meteo.com/v1/forecast?latitude=31.2304&longitude=121.4737' +
        '&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1'
    )
  })

  it('刷新节奏与超时和旧版一致', () => {
    expect(REFRESH_MS).toBe(30 * 60 * 1000)
    expect(TIMEOUT_MS).toBe(8000)
  })
})

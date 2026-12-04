import { describe, expect, it } from 'vitest'
import {
  buildForecastUrl,
  buildGeocodeUrl,
  describeWeather,
  formatTemperature,
  visibleBlocks,
} from '../../plugins/com.desktoppet.weather/index.js'

describe('天气插件', () => {
  it('已知天气码给中文与图标，未知码有兜底', () => {
    expect(describeWeather(0)).toEqual({ label: '晴', glyph: '☀' })
    expect(describeWeather(61)).toEqual({ label: '雨', glyph: '☂' })
    expect(describeWeather(999)).toEqual({ label: '未知', glyph: '?' })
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
        '&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m' +
        '&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1'
    )
  })

  it('表单态只留输入，数据态只留天气内容', () => {
    expect(visibleBlocks('form')).toEqual({ head: false, form: true, main: false, meta: false })
    expect(visibleBlocks('body')).toEqual({ head: true, form: false, main: true, meta: true })
  })
})

// @vitest-environment jsdom
import { expect, it, describe } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import M3Slider from '../../../../src/components/ui/m3/M3Slider.vue'

it('渲染 md-slider 的 min/max/step 与 aria-label', async () => {
  const html = await renderToString(
    h(M3Slider, { modelValue: 12, min: 0, max: 40, step: 1, ariaLabel: '模糊度' })
  )
  expect(html).toContain('<md-slider')
  expect(html).toContain('min="0"')
  expect(html).toContain('max="40"')
  expect(html).toContain('step="1"')
  expect(html).toContain('value="12"')
  expect(html).toContain('aria-label="模糊度"')
})

it('滑块右侧实时显示当前值', async () => {
  const html = await renderToString(
    h(M3Slider, { modelValue: 12.5, min: 0, max: 40, step: 1, ariaLabel: '模糊度' })
  )
  expect(html).toMatch(/class="value"[^>]*>\s*12\.5/)
})

/** 挂真实组件，返回 md-slider 元素与父组件的绑定值 ref（复现受控回写打架） */
function mountSlider(initial: number) {
  const value = ref(initial)
  const container = document.createElement('div')
  const app = createApp({
    render: () =>
      h(M3Slider, {
        modelValue: value.value,
        min: 0.3,
        max: 1,
        step: 0.1,
        ariaLabel: '透明度',
        'onUpdate:modelValue': (v: number) => {
          value.value = v
        },
        onChange: (v: number) => {
          value.value = v
        },
      }),
  })
  app.mount(container)
  const slider = container.querySelector('md-slider') as unknown as HTMLElement & { value: string }
  return { slider, value }
}

function fire(slider: HTMLElement, type: string): void {
  slider.dispatchEvent(new Event(type, { bubbles: true }))
}

describe('拖动中屏蔽外部回写', () => {
  it('change 回写的滞后值不打断拖动中的 thumb', async () => {
    const { slider, value } = mountSlider(0.7)
    // 指针拖到 0.6：input 更新父值（乐观更新，同步）
    slider.value = '0.6'
    fire(slider, 'input')
    await nextTick()
    expect(value.value).toBe(0.6)
    // 模拟受控回写：外部把滞后的 0.5 写回绑定值（useSettings 乐观更新晚一拍）
    value.value = 0.5
    await nextTick()
    // thumb 不应被拉回 0.5——拖动中绑定值锁定为内部拖动值
    expect(Number(slider.value)).toBe(0.6)
  })

  it('松手（change）后恢复跟随外部值', async () => {
    const { slider, value } = mountSlider(0.7)
    slider.value = '0.6'
    fire(slider, 'input')
    await nextTick()
    // 松手：change 提交，内部拖动值清空
    fire(slider, 'change')
    await nextTick()
    // 之后外部再改值，thumb 正常跟随
    value.value = 0.9
    await nextTick()
    expect(Number(slider.value)).toBe(0.9)
  })

  it('change 时父值已被乐观更新，不产生第二次回写', async () => {
    const { slider, value } = mountSlider(0.7)
    slider.value = '0.6'
    fire(slider, 'input')
    await nextTick()
    slider.value = '0.8'
    fire(slider, 'change')
    await nextTick()
    expect(value.value).toBe(0.8)
    expect(Number(slider.value)).toBe(0.8)
  })
})

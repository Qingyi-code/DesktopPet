import type { CardSpec } from './grid'

export const DEMO_CARDS: CardSpec[] = [
  {
    key: 'demo.clock',
    title: '时钟',
    defaultSizeId: 'medium',
    sizes: [
      { id: 'small', w: 1, h: 1, label: '小' },
      { id: 'medium', w: 2, h: 2, label: '中' },
      { id: 'large', w: 3, h: 3, label: '大' },
    ],
  },
  {
    key: 'demo.weather',
    title: '天气',
    defaultSizeId: 'wide',
    sizes: [
      { id: 'wide', w: 2, h: 1, label: '宽' },
      { id: 'tall', w: 2, h: 3, label: '高' },
    ],
  },
  {
    key: 'demo.todo',
    title: '待办',
    defaultSizeId: 'medium',
    sizes: [
      { id: 'medium', w: 2, h: 2, label: '中' },
      { id: 'large', w: 4, h: 3, label: '大' },
    ],
  },
  {
    key: 'demo.note',
    title: '便签',
    defaultSizeId: 'small',
    sizes: [
      { id: 'small', w: 1, h: 1, label: '小' },
      { id: 'medium', w: 2, h: 1, label: '中' },
      { id: 'large', w: 2, h: 2, label: '大' },
    ],
  },
]

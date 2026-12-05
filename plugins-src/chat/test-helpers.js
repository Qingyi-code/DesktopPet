// store 测试共用的假宿主：storage 用 Map 顶，所有写删操作都有记录可断言，
// llm 按给定分片流式吐字并把每次收到的 messages 记进 ctx.llmCalls（整个请求记进 llmRequests）。
const MODELS = [
  {
    id: 'm1',
    name: 'OpenAI',
    type: 'openai',
    active: true,
    capabilities: { streaming: true, thinking: ['off', 'low', 'medium', 'high'], context: true, images: true },
  },
  {
    id: 'm2',
    name: '诗酱',
    type: 'shijiang',
    active: false,
    capabilities: { streaming: false, thinking: [], context: false, images: true },
  },
]

export function makeCtx(chunks = [], gate = null) {
  const storage = new Map()
  const ctx = {
    isExpanded: true,
    log: { info: () => {}, warn: () => {} },
    requestExpand: () => {},
    llmCalls: [],
    llmRequests: [],
    savedKeys: [],
    removedKeys: [],
    removedFiles: [],
    savedFiles: [],
    services: {
      storage: {
        get: async (key) => storage.get(key),
        set: async (key, value) => {
          ctx.savedKeys.push(key)
          storage.set(key, value)
        },
        remove: async (key) => {
          ctx.removedKeys.push(key)
          storage.delete(key)
        },
      },
      files: {
        save: async (blob, opts) => {
          ctx.savedFiles.push(opts?.ext ?? '')
          return { name: 'f0.jpg', mime: 'image/jpeg', url: 'blob:f0' }
        },
        remove: async (name) => {
          ctx.removedFiles.push(name)
        },
        url: (name) => `asset://${name}`,
      },
      llm: {
        listModels: async () => MODELS.map((model) => ({ ...model })),
        chat: async function* (req) {
          ctx.llmCalls.push(req.messages)
          ctx.llmRequests.push(req)
          for (let i = 0; i < chunks.length; i += 1) {
            if (gate && i === chunks.length - 1) await gate
            yield chunks[i]
          }
        },
      },
    },
  }
  return ctx
}

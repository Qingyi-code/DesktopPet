// 浏览器 API 封装：图片压缩与 dataUrl。依赖 canvas / FileReader，不进单测。

/** Blob → data URL；读不出来给空串，让上层按纯文字降级 */
export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error || new Error('读取图片失败'))
    reader.readAsDataURL(blob)
  })
}

/** 长边压到 1280 以内：原图 base64 后动辄几 MB，每轮重传会把额度吃光。
 *  压缩失败就退回原图，别让发图这件事整体失败 */
export async function compressImage(file, log) {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const painter = canvas.getContext('2d')
    if (!painter) throw new Error('没有画布')
    // JPEG 没有透明通道：先铺一层白，免得截图里的透明区域变成黑块
    painter.fillStyle = '#ffffff'
    painter.fillRect(0, 0, width, height)
    painter.drawImage(bitmap, 0, 0, width, height)
    if (typeof bitmap.close === 'function') bitmap.close()
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    return blob ?? file
  } catch (err) {
    log?.warn?.('压缩图片失败，改用原图', err)
    return file
  }
}

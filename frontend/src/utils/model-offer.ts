/**
 * Spots the "this is a paid 3D model" refusal from the model file route.
 *
 * The viewer downloads the model as an ArrayBuffer (or a Blob), so an error
 * body arrives as bytes rather than JSON. This reads either shape and says
 * whether the server refused because the model is paid.
 */
function blobText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') return blob.text()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })
}

export async function paidLockDetail(error: unknown): Promise<string | null> {
  const response = (error as { response?: { status?: number; data?: unknown } })?.response
  if (!response || (response.status !== 401 && response.status !== 403)) return null
  let data: unknown = response.data
  try {
    // Checked by type name, not instanceof, so a buffer made in another context is still read.
    const kind = Object.prototype.toString.call(data)
    if (kind === '[object Blob]' || kind === '[object File]') data = await blobText(data as Blob)
    else if (kind === '[object ArrayBuffer]') data = new TextDecoder().decode(data as ArrayBuffer)
    if (typeof data === 'string') data = JSON.parse(data)
  } catch {
    return null
  }
  const detail = (data as { detail?: unknown } | null)?.detail
  return typeof detail === 'string' && /paid 3D model/i.test(detail) ? detail : null
}

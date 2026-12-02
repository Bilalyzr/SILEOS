import { describe, expect, it } from 'vitest'
import { paidLockDetail } from '../model-offer'

const bytes = (obj: unknown) => new TextEncoder().encode(JSON.stringify(obj)).buffer
const err = (status: number, data: unknown) => ({ response: { status, data } })
const PAID = { detail: 'This is a paid 3D model. Buy it to open it.' }

describe('paidLockDetail', () => {
  it('reads the paid refusal from an ArrayBuffer body (how the viewer downloads)', async () => {
    expect(await paidLockDetail(err(403, bytes(PAID)))).toContain('paid 3D model')
    expect(await paidLockDetail(err(401, bytes(PAID)))).toContain('paid 3D model')
  })
  it('reads it from a Blob, a JSON object and a JSON string', async () => {
    expect(await paidLockDetail(err(403, new Blob([JSON.stringify(PAID)])))).toContain('paid 3D model')
    expect(await paidLockDetail(err(403, PAID))).toContain('paid 3D model')
    expect(await paidLockDetail(err(403, JSON.stringify(PAID)))).toContain('paid 3D model')
  })
  it('ignores other refusals and errors', async () => {
    expect(await paidLockDetail(err(403, { detail: 'This model is private. Open it through an accessible lesson or published lab.' }))).toBeNull()
    expect(await paidLockDetail(err(404, PAID))).toBeNull()
    expect(await paidLockDetail(err(500, PAID))).toBeNull()
    expect(await paidLockDetail(new Error('Network Error'))).toBeNull()
    expect(await paidLockDetail(null)).toBeNull()
  })
  it('does not throw on a body that is not JSON', async () => {
    expect(await paidLockDetail(err(403, new TextEncoder().encode('<html>forbidden</html>').buffer))).toBeNull()
    expect(await paidLockDetail(err(403, 'plain text'))).toBeNull()
  })
})

import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Lock, Loader2 } from 'lucide-react'
import { threeDAPI, type ModelOffer } from '@/api/threeD'
import { useAuthStore } from '@/store/auth'
import { ensureRazorpayLoaded } from '@/utils/razorpay'
import { formatInr } from '@/utils/model-pricing'

const PAYMENT_DOWN = 'The payment service is not available right now. Nothing was charged. Please try again in a few minutes.'

/** An error page from the web edge (Cloudflare) rather than a message from our server. */
function isEdgeError(data: unknown): boolean {
  if (typeof data === 'string') return /cloudflare/i.test(data)
  const type = (data as { type?: unknown } | null)?.type
  return typeof type === 'string' && /cloudflare\.com/i.test(type)
}

function reason(err: unknown, fallback: string): string {
  const response = (err as { response?: { status?: number; data?: { detail?: unknown } } })?.response
  if (response && isEdgeError(response.data)) return PAYMENT_DOWN
  const detail = response?.data?.detail
  if (typeof detail === 'string' && detail.trim()) return detail
  if (response?.status && response.status >= 500) return PAYMENT_DOWN
  return (err as Error)?.message || fallback
}

/**
 * Shown in place of a 3D model the viewer is not allowed to open because it is
 * paid. It shows the price and a Buy button; paying opens Razorpay, the server
 * verifies the payment, and only then is `onUnlocked` called. Nothing is
 * granted from the browser.
 */
export function ModelPurchaseCard({ modelId, onUnlocked }: { modelId: number; onUnlocked: () => void }) {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const [offer, setOffer] = useState<ModelOffer | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    if (!isAuthenticated) {
      setLoading(false)
      return
    }
    threeDAPI
      .offer(modelId)
      .then((data) => { if (!cancelled) setOffer(data) })
      .catch(() => { if (!cancelled) setOffer(null) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [modelId, isAuthenticated])

  async function buy() {
    if (!isAuthenticated) {
      navigate(`/login/lms?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`)
      return
    }
    setBusy(true)
    setError('')
    try {
      const order = await threeDAPI.createOrder(modelId)
      await ensureRazorpayLoaded()
      const Razorpay = (window as unknown as { Razorpay: new (options: Record<string, unknown>) => { open: () => void; on: (name: string, cb: (r: unknown) => void) => void } }).Razorpay
      const checkout = new Razorpay({
        key: order.key_id,
        amount: order.amount,
        currency: order.currency || 'INR',
        name: 'SashaInfinity',
        description: offer?.title || '3D model',
        order_id: order.order_id,
        prefill: { name: user?.display_name ?? '', email: user?.user_email ?? '' },
        theme: { color: '#f97316' },
        // Never grant anything here: the handler only asks the server to verify.
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            await threeDAPI.verifyPayment(modelId, {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            })
            toast.success('Payment confirmed. The 3D model is unlocked.')
            onUnlocked()
          } catch (verifyErr) {
            const message = reason(verifyErr, 'Payment verification failed. Contact support before paying again.')
            setError(message)
            toast.error(message)
          } finally {
            setBusy(false)
          }
        },
        modal: { ondismiss: () => setBusy(false) },
      })
      checkout.open()
    } catch (err) {
      const message = reason(err, 'Could not start the payment')
      setError(message)
      toast.error(message)
      setBusy(false)
    }
  }

  if (loading) {
    return <div className="rounded-xl border border-gray-200 bg-gray-50 p-6 text-sm text-gray-500" role="status">Checking this model…</div>
  }
  // Already open to this user (for example just after a purchase): let the viewer retry.
  if (offer?.has_access) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800" data-testid="model-unlocked">
        You have access to this model.{' '}
        <button type="button" className="underline" onClick={onUnlocked}>Open it</button>
      </div>
    )
  }

  const listed = offer?.price_inr ?? null
  const price = offer?.effective_price_inr ?? 0
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-5" data-testid="model-purchase-card">
      <div className="flex items-start gap-3">
        <Lock className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-700" aria-hidden />
        <div className="flex-1">
          <h4 className="font-semibold text-gray-900">{offer?.title ? `“${offer.title}” is a paid 3D model` : 'This is a paid 3D model'}</h4>
          {offer && offer.can_buy_now ? (
            <>
              <p className="mt-1 text-sm text-gray-700">
                One payment unlocks it for good.{' '}
                <span className="font-semibold" data-testid="model-price">{formatInr(price)}</span>
                {listed !== null && listed > price && <span className="text-gray-500"> (was {formatInr(listed)})</span>}
                <span className="text-gray-500"> · GST included</span>
              </p>
              <button
                type="button"
                onClick={buy}
                disabled={busy}
                className="mt-3 inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {busy ? 'Processing…' : `Buy · ${formatInr(price)}`}
              </button>
            </>
          ) : !isAuthenticated ? (
            <>
              <p className="mt-1 text-sm text-gray-700">Sign in to see the price and buy this model.</p>
              <button type="button" onClick={buy} className="mt-3 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700">Sign in</button>
            </>
          ) : (
            <p className="mt-1 text-sm text-gray-700" data-testid="model-not-on-sale">This model is not on sale right now. Ask your instructor or an administrator.</p>
          )}
          {offer?.campus_price_inr ? (
            <p className="mt-2 rounded-lg bg-white/70 p-2 text-xs text-gray-700" data-testid="model-campus-note">
              Your campus{offer.campuses && offer.campuses.length ? ` (${offer.campuses.join(', ')})` : ''} can license this model for all its
              members for <span className="font-semibold">{formatInr(offer.campus_price_inr)}</span>. Ask your campus administrator.
            </p>
          ) : null}
          {isAuthenticated && (
            <p className="mt-2 text-xs text-gray-500">
              Already bought it? <Link className="underline" to="/my-3d-models">See your 3D models</Link>
            </p>
          )}
          {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
        </div>
      </div>
    </div>
  )
}

export default ModelPurchaseCard

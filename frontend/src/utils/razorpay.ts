/** Loads Razorpay's checkout script once. Throws a plain message when it cannot load. */
export async function ensureRazorpayLoaded(): Promise<void> {
  const w = window as unknown as { Razorpay?: unknown }
  if (w.Razorpay) return
  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://checkout.razorpay.com/v1/checkout.js"]')
    if (existing) {
      if (w.Razorpay) return resolve()
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error('Could not load the payment window')))
      return
    }
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Could not load the payment window'))
    document.body.appendChild(script)
  })
  if (!w.Razorpay) throw new Error('The payment window did not start. Turn off ad blockers and try again.')
}

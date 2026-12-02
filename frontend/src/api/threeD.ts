/**
 * 3D model library client (Phase 2) — mirrors backend/app/routers/three_d.py.
 * GLB uploads are magic-byte validated server-side; files stream through
 * the authenticated axios instance as blobs (never public URLs).
 */
import { api } from './axios'

export interface ThreeDModel {
  id: number
  title: string
  format: string
  file_size_bytes: number
  created_at: string
  owner_id?: number
  is_library?: boolean
  price_inr?: number | null
  discount_price_inr?: number | null
  effective_price_inr?: number
  is_paid?: boolean
  is_for_sale?: boolean
}

/** What a buyer needs to know about one library model. */
export interface ModelOffer {
  model_id: number
  title: string
  is_paid: boolean
  price_inr: number | null
  discount_price_inr: number | null
  effective_price_inr: number
  has_access: boolean
  access_reason: 'admin' | 'owner' | 'purchased' | 'campus_license' | null
  can_buy_now: boolean
  /** Shown only to members of a campus: what a campus licence for all its members costs. */
  campus_price_inr?: number | null
  campuses?: string[]
}

export interface ModelPurchase {
  model_id: number
  title: string
  granted_at: string | null
  source: 'purchase' | 'admin' | 'campus_license'
  order_id: number | null
  amount_inr: number | null
  /** Set for a campus licence: the campus and the day it ends (empty = no end date). */
  campus?: string | null
  valid_until?: string | null
}

export interface ModelOrder { order_id: string; amount: number; currency: string; key_id: string }
export interface ModelPaymentProof { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }

export const threeDAPI = {
  restoreLibrary: async () => (await api.post<{models: {model_id: number; title: string}[]}>('/three-d/models/restore-library')).data,
  upload: async (title: string, file: File) => {
    const form = new FormData()
    form.append('file', file)
    const { data } = await api.post<ThreeDModel>(`/three-d/models?title=${encodeURIComponent(title)}`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  },
  list: async () => {
    // `library` = admin-shared models (content libraries, 2026-09-05)
    const { data } = await api.get<{ models: ThreeDModel[]; library: ThreeDModel[] }>('/three-d/models')
    return data
  },
  offer: async (id: number) => (await api.get<ModelOffer>(`/three-d/models/${id}/offer`)).data,
  purchases: async () => (await api.get<{ purchases: ModelPurchase[] }>('/three-d/purchases')).data,
  createOrder: async (id: number) => (await api.post<ModelOrder>('/payments/create-order', { three_d_model_id: id })).data,
  verifyPayment: async (id: number, proof: ModelPaymentProof) =>
    (await api.post<{ success: boolean; message: string }>('/payments/verify', { ...proof, three_d_model_id: id })).data,
  /** Pre-build T2/T3 GLBs on the server (gltf-transform). 503 when the tool is missing. */
  buildTiers: async (id: number) => (await api.post<{ model_id: number; tiers: Record<string, string>; sizes: Record<string, number> }>(`/three-d/models/${id}/build-tiers`)).data,
  remove: async (id: number) => {
    const { data } = await api.delete(`/three-d/models/${id}`)
    return data
  },
  /** Authenticated blob download for the viewer (three.js GLTFLoader). */
  downloadBytes: async (id: number, tier?: 'T2' | 'T3', onProgress?: (percent: number) => void): Promise<ArrayBuffer> => {
    const res = await api.get<ArrayBuffer>(`/three-d/models/${id}/file`, {
      responseType: 'arraybuffer', params: tier ? { tier } : undefined,
      onDownloadProgress: event => { if (event.total) onProgress?.(Math.min(99, Math.round(100 * event.loaded / event.total))) },
    })
    return res.data
  },
  downloadUrl: async (id: number, tier?: 'T2' | 'T3'): Promise<string> => {
    const res = await api.get(`/three-d/models/${id}/file`, { responseType: 'blob', params: tier ? { tier } : undefined })
    return URL.createObjectURL(res.data as Blob)
  },
}

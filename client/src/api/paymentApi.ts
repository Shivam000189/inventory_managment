import { apiClient } from './client'

function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `pay_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

export const paymentApi = {
  list: (params?: any) => apiClient.get('/payments', { params }),
  create: (payload: any, idempotencyKey?: string) =>
    apiClient.post('/payments', payload, {
      headers: {
        'Idempotency-Key': idempotencyKey || payload?.idempotencyKey || generateIdempotencyKey(),
      },
    }),
}

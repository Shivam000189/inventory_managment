import { apiClient } from './client'

function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `ret_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

export const returnApi = {
  list: (params?: any) => apiClient.get('/returns', { params }),
  eligibleOrders: (params?: any) => apiClient.get('/returns/eligible-orders/list', { params }),
  create: (payload: any, idempotencyKey?: string) =>
    apiClient.post('/returns', payload, {
      headers: {
        'Idempotency-Key': idempotencyKey || payload?.idempotencyKey || generateIdempotencyKey(),
      },
    }),
  get: (returnId: string) => apiClient.get(`/returns/${returnId}`),
  refund: (returnId: string, payload: any, idempotencyKey?: string) =>
    apiClient.post(`/returns/${returnId}/refunds`, payload, {
      headers: {
        'Idempotency-Key': idempotencyKey || payload?.idempotencyKey || generateIdempotencyKey(),
      },
    }),
  updateRefund: (returnId: string, refundId: string, payload: any) =>
    apiClient.patch(`/returns/${returnId}/refunds/${refundId}`, payload),
  cancel: (returnId: string) => apiClient.patch(`/returns/${returnId}/cancel`),
}

import { apiClient } from './client'

export const receivingApi = {
  list: (params?: any) => apiClient.get('/receiving', { params }),
  pendingOrders: () => apiClient.get('/receiving/pending-orders'),
  create: (payload: any, idempotencyKey?: string) =>
    apiClient.post('/receiving', payload, {
      headers: {
        'Idempotency-Key':
          idempotencyKey ||
          (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `grn-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`),
      },
    }),
}

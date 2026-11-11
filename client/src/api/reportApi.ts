import { apiClient } from './client'

export const reportApi = {
  summary: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString()
    return apiClient.get(`/reports/summary${qs ? `?${qs}` : ''}`)
  },
}

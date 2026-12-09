import { apiClient } from '../api/client'

export type BusinessStatus = 'active' | 'suspended' | 'deactivated'
export type BusinessAdminStatus = 'active' | 'inactive'

export interface PlatformMeta {
  page: number
  limit: number
  total: number
  pages: number
}

export interface PlatformPage<T> {
  items: T[]
  meta: PlatformMeta
}

export interface PlatformOverview {
  businesses: {
    total: number
    active: number
    suspended: number
    deactivated: number
    createdThisMonth: number
  }
  businessAdmins: {
    total: number
    active: number
    inactive: number
  }
  salespeople: {
    total: number
    active: number
    pending: number
    inactive: number
  }
}

export interface PlatformBusiness {
  id: string
  name: string
  industry: string
  businessType: string
  phone: string | null
  email: string | null
  city: string | null
  state: string | null
  country: string | null
  status: BusinessStatus
  createdAt: string
  updatedAt: string
  businessAdmin: { id: string; name: string; email: string } | null
}

export interface PlatformBusinessAdmin {
  id: string
  name: string
  email: string
  status: BusinessAdminStatus
  createdAt: string
  business: { id: string; name: string; industry: string } | null
}

export interface PlatformListFilters {
  page: number
  limit: number
  q?: string
  status?: string
  industry?: string
  createdFrom?: string
  createdTo?: string
  withoutBusiness?: boolean
}

export interface CreateBusinessInput {
  name: string
  industry: string
  businessType: string
  country: string
  currency: string
  email?: string
  phone?: string
  address?: string
  city?: string
  state?: string
  gstin?: string
  adminName: string
  adminEmail: string
}

export interface CreatedBusinessCredentials {
  business: { id: string; name: string; industry: string; businessType: string; status: BusinessStatus }
  businessAdmin: {
    id: string
    name: string
    email: string
    status: BusinessAdminStatus
    mustChangePassword: boolean
  }
  temporaryPassword: string
}

export interface BusinessStatusResult {
  id: string
  name: string
  status: BusinessStatus
}

export interface BusinessAdminStatusResult {
  id: string
  name: string
  email: string
  status: BusinessAdminStatus
}

export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'cancelled'
export type BillingCycle = 'monthly' | 'yearly'
export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'converted' | 'archived'

export interface DemoLead {
  id: string
  email: string
  source: string
  status: LeadStatus
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface FeatureCatalogItem {
  key: string
  label: string
  category: string
}

export interface SubscriptionPlan {
  id: string
  name: string
  slug: string
  description: string
  monthlyPrice: number
  yearlyPrice: number
  currency: string
  maxUsers: number
  maxProducts: number
  features: string[]
  highlights: string[]
  isPopular: boolean
  isActive: boolean
  subscriberCount: number
  createdAt: string
  updatedAt: string
}

export interface PlanUpsertInput {
  name: string
  slug?: string
  description: string
  monthlyPrice: number
  yearlyPrice: number
  currency: string
  maxUsers: number
  maxProducts: number
  features?: string[]
  highlights?: string[]
  isPopular: boolean
  isActive: boolean
}

export interface BusinessSubscriptionItem {
  businessId: string
  businessName: string
  industry: string
  businessStatus: BusinessStatus
  businessEmail: string | null
  owner: { id: string; name: string; email: string } | null
  subscription: {
    id: string
    status: SubscriptionStatus
    billingCycle: BillingCycle
    startsAt: string
    endsAt: string | null
    notes: string
    updatedAt: string
    plan: {
      id: string
      name: string
      slug: string
      monthlyPrice: number
      yearlyPrice: number
      currency: string
    }
  } | null
}

export interface AssignSubscriptionInput {
  planId: string
  status: SubscriptionStatus
  billingCycle: BillingCycle
  endsAt?: string | null
  notes?: string
}

export interface PlatformSettingsPayload {
  profile: {
    id: string
    name: string
    email: string
  }
  settings: {
    platformName: string
    supportEmail: string
    defaultCurrency: string
    defaultTrialDays: number
    allowSelfSignup: boolean
    maintenanceMode: boolean
    updatedAt: string | null
  }
}

export interface PlatformRequestOptions {
  force?: boolean
}

const CACHE_TTL_MS = 30_000
const responseCache = new Map<string, { data: unknown; expiresAt: number }>()
const inFlightRequests = new Map<string, Promise<unknown>>()

function stableKey(prefix: string, params?: Record<string, unknown>): string {
  if (!params) return prefix
  const entries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .sort(([a], [b]) => a.localeCompare(b))
  if (entries.length === 0) return prefix
  return `${prefix}?${entries.map(([k, v]) => `${k}=${String(v)}`).join('&')}`
}

function cachedGet<T>(
  key: string,
  fetcher: () => Promise<T>,
  options?: PlatformRequestOptions,
  ttlMs = CACHE_TTL_MS,
): Promise<T> {
  if (!options?.force) {
    const hit = responseCache.get(key)
    if (hit && hit.expiresAt > Date.now()) {
      return Promise.resolve(hit.data as T)
    }
  }
  const existing = inFlightRequests.get(key)
  if (existing) {
    return existing as Promise<T>
  }
  const promise = fetcher()
    .then((data) => {
      responseCache.set(key, { data, expiresAt: Date.now() + ttlMs })
      return data
    })
    .finally(() => {
      inFlightRequests.delete(key)
    })
  inFlightRequests.set(key, promise)
  return promise
}

export function invalidatePlatformCache(prefix?: string): void {
  if (!prefix) {
    responseCache.clear()
    return
  }
  for (const key of responseCache.keys()) {
    if (key.startsWith(prefix)) responseCache.delete(key)
  }
}

export const platformApi = {
  overview: (options?: PlatformRequestOptions) =>
    cachedGet('/platform/overview', () => apiClient.get<PlatformOverview>('/platform/overview'), options),
  businesses: (filters: PlatformListFilters, options?: PlatformRequestOptions) =>
    cachedGet(
      stableKey('/platform/businesses', { ...filters }),
      () => apiClient.get<PlatformPage<PlatformBusiness>>('/platform/businesses', { params: { ...filters } }),
      options,
    ),
  businessAdmins: (filters: PlatformListFilters, options?: PlatformRequestOptions) =>
    cachedGet(
      stableKey('/platform/business-admins', { ...filters }),
      () => apiClient.get<PlatformPage<PlatformBusinessAdmin>>('/platform/business-admins', { params: { ...filters } }),
      options,
    ),
  createBusiness: async (input: CreateBusinessInput) => {
    const res = await apiClient.post<CreatedBusinessCredentials>('/platform/businesses', input)
    invalidatePlatformCache('/platform/overview')
    invalidatePlatformCache('/platform/businesses')
    invalidatePlatformCache('/platform/business-admins')
    invalidatePlatformCache('/platform/subscriptions')
    return res
  },
  setBusinessStatus: async (businessId: string, status: BusinessStatus) => {
    const res = await apiClient.patch<BusinessStatusResult>(
      `/platform/businesses/${encodeURIComponent(businessId)}/status`,
      { status },
    )
    invalidatePlatformCache('/platform/overview')
    invalidatePlatformCache('/platform/businesses')
    return res
  },
  setBusinessAdminStatus: async (userId: string, status: BusinessAdminStatus) => {
    const res = await apiClient.patch<BusinessAdminStatusResult>(
      `/platform/business-admins/${encodeURIComponent(userId)}/status`,
      { status },
    )
    invalidatePlatformCache('/platform/overview')
    invalidatePlatformCache('/platform/business-admins')
    return res
  },

  // Plans & Feature Control
  plans: (options?: PlatformRequestOptions) =>
    cachedGet(
      '/platform/plans',
      () => apiClient.get<{ plans: SubscriptionPlan[]; featureCatalog: FeatureCatalogItem[] }>('/platform/plans'),
      options,
    ),
  createPlan: async (input: PlanUpsertInput) => {
    const res = await apiClient.post<SubscriptionPlan>('/platform/plans', input)
    invalidatePlatformCache('/platform/plans')
    invalidatePlatformCache('/platform/overview')
    return res
  },
  updatePlan: async (planId: string, input: PlanUpsertInput) => {
    const res = await apiClient.put<SubscriptionPlan>(`/platform/plans/${encodeURIComponent(planId)}`, input)
    invalidatePlatformCache('/platform/plans')
    invalidatePlatformCache('/platform/subscriptions')
    return res
  },
  deletePlan: async (planId: string) => {
    const res = await apiClient.delete<{ id: string; deleted: boolean }>(`/platform/plans/${encodeURIComponent(planId)}`)
    invalidatePlatformCache('/platform/plans')
    invalidatePlatformCache('/platform/overview')
    return res
  },
  updatePlanFeatures: async (planId: string, features: string[]) => {
    const res = await apiClient.put<SubscriptionPlan>(`/platform/plans/${encodeURIComponent(planId)}/features`, {
      features,
    })
    invalidatePlatformCache('/platform/plans')
    return res
  },

  // Business Subscriptions
  subscriptions: (
    filters: { page: number; limit: number; q?: string; status?: string; planId?: string },
    options?: PlatformRequestOptions,
  ) =>
    cachedGet(
      stableKey('/platform/subscriptions', { ...filters }),
      () => apiClient.get<PlatformPage<BusinessSubscriptionItem>>('/platform/subscriptions', { params: { ...filters } }),
      options,
    ),
  assignSubscription: async (businessId: string, input: AssignSubscriptionInput) => {
    const res = await apiClient.put(`/platform/subscriptions/${encodeURIComponent(businessId)}`, input)
    invalidatePlatformCache('/platform/subscriptions')
    invalidatePlatformCache('/platform/overview')
    invalidatePlatformCache('/platform/businesses')
    invalidatePlatformCache('/platform/plans')
    return res
  },

  // Platform Settings & Profile
  getSettings: (options?: PlatformRequestOptions) =>
    cachedGet('/platform/settings', () => apiClient.get<PlatformSettingsPayload>('/platform/settings'), options),
  updateSettings: async (payload: {
    profile?: { name: string }
    settings?: Omit<PlatformSettingsPayload['settings'], 'updatedAt'>
  }) => {
    const res = await apiClient.patch<PlatformSettingsPayload>('/platform/settings', payload)
    invalidatePlatformCache('/platform/settings')
    return res
  },

  // Demo / Landing Page Leads
  leads: (
    filters: { page: number; limit: number; q?: string; status?: string },
    options?: PlatformRequestOptions,
  ) =>
    cachedGet(
      stableKey('/platform/leads', { ...filters }),
      () => apiClient.get<PlatformPage<DemoLead>>('/platform/leads', { params: { ...filters } }),
      options,
    ),
  updateLead: async (leadId: string, input: { status?: LeadStatus; notes?: string | null }) => {
    const res = await apiClient.patch<{ lead: DemoLead }>(`/platform/leads/${encodeURIComponent(leadId)}`, input)
    invalidatePlatformCache('/platform/leads')
    return res
  },
  deleteLead: async (leadId: string) => {
    const res = await apiClient.delete<{ id: string; deleted: boolean }>(`/platform/leads/${encodeURIComponent(leadId)}`)
    invalidatePlatformCache('/platform/leads')
    return res
  },
}

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BarChart3,
  Boxes,
  Check,
  Layers,
  RefreshCw,
  Save,
  ShieldCheck,
  ShoppingCart,
  Sliders,
  Sparkles,
  Truck,
  Zap,
} from 'lucide-react'
import { platformApi, type FeatureCatalogItem, type SubscriptionPlan } from './platformApi'
import { InlineError, PageHeading } from './components'

const CATEGORY_META: Record<string, { span: number; twoCol?: boolean; icon: typeof Layers }> = {
  'Sales & POS': { span: 7, twoCol: true, icon: ShoppingCart },
  'Core': { span: 5, icon: Layers },
  'Industry Modules': { span: 8, twoCol: true, icon: Boxes },
  'Supply Chain': { span: 4, icon: Truck },
  'Administration': { span: 4, icon: ShieldCheck },
  'Intelligence': { span: 4, icon: BarChart3 },
  'Automation': { span: 4, icon: Zap },
}

export function PlatformFeatureControlPage() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [catalog, setCatalog] = useState<FeatureCatalogItem[]>([])
  const [selectedPlanId, setSelectedPlanId] = useState('')
  const [draftFeatures, setDraftFeatures] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [savedNotice, setSavedNotice] = useState('')
  const [viewMode, setViewMode] = useState<'matrix' | 'bento'>('matrix')

  const catalogKeySet = useMemo(() => new Set(catalog.map((item) => item.key)), [catalog])

  const sanitizeToCatalog = useCallback(
    (features: string[]) => {
      if (catalogKeySet.size === 0) return Array.from(new Set(features))
      return Array.from(new Set(features.filter((key) => catalogKeySet.has(key))))
    },
    [catalogKeySet],
  )

  const loadData = useCallback(async (force = false) => {
    setLoading(true)
    setError('')
    try {
      const data = await platformApi.plans({ force })
      const validKeys = new Set(data.featureCatalog.map((item) => item.key))
      const clean = (features: string[]) => Array.from(new Set(features.filter((key) => validKeys.has(key))))
      setPlans(data.plans)
      setCatalog(data.featureCatalog)
      if (data.plans.length > 0) {
        setSelectedPlanId((current) => {
          const match = data.plans.find((p) => p.id === current)
          const target = match || data.plans[0]
          setDraftFeatures(clean(target.features))
          return target.id
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load feature controls.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId) || null,
    [plans, selectedPlanId],
  )

  const handleSelectPlan = (plan: SubscriptionPlan) => {
    setSelectedPlanId(plan.id)
    setDraftFeatures(sanitizeToCatalog(plan.features))
    setSavedNotice('')
    setError('')
  }

  const toggleFeature = (key: string) => {
    setSavedNotice('')
    setDraftFeatures((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    )
  }

  const isDirty = useMemo(() => {
    if (!selectedPlan) return false
    const cleanPlan = sanitizeToCatalog(selectedPlan.features)
    if (cleanPlan.length !== draftFeatures.length) return true
    const currentSet = new Set(cleanPlan)
    return draftFeatures.some((f) => !currentSet.has(f))
  }, [selectedPlan, draftFeatures, sanitizeToCatalog])

  const groupedCatalog = useMemo(() => {
    const groups = new Map<string, FeatureCatalogItem[]>()
    for (const item of catalog) {
      const list = groups.get(item.category) || []
      list.push(item)
      groups.set(item.category, list)
    }
    const order = ['Sales & POS', 'Core', 'Industry Modules', 'Supply Chain', 'Administration', 'Intelligence', 'Automation']
    return Array.from(groups.entries()).sort((a, b) => {
      const ia = order.indexOf(a[0])
      const ib = order.indexOf(b[0])
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
    })
  }, [catalog])

  const saveFeatures = async () => {
    if (!selectedPlan || saving) return
    setSaving(true)
    setError('')
    setSavedNotice('')
    try {
      const updated = await platformApi.updatePlanFeatures(selectedPlan.id, draftFeatures)
      setPlans((current) => current.map((p) => (p.id === updated.id ? updated : p)))
      setDraftFeatures(updated.features)
      setSavedNotice(`Saved feature access for ${updated.name}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save feature access.')
    } finally {
      setSaving(false)
    }
  }

  const enabledPct = catalog.length > 0 ? Math.min(100, Math.round((draftFeatures.length / catalog.length) * 100)) : 0

  return (
    <>
      <PageHeading
        eyebrow={<>Platform <span>/</span> <strong>Feature Control</strong></>}
        title="Feature Control"
        description="Control which StockRoom modules and capabilities users can access in each subscription plan."
        action={
          <>
            <div className="platform-segmented" role="group" aria-label="View mode">
              <button
                type="button"
                className={viewMode === 'matrix' ? 'is-active' : ''}
                onClick={() => setViewMode('matrix')}
              >
                All Plans Matrix
              </button>
              <button
                type="button"
                className={viewMode === 'bento' ? 'is-active' : ''}
                onClick={() => setViewMode('bento')}
              >
                Category Bento
              </button>
            </div>
            <button className="platform-button" type="button" onClick={() => void loadData(true)} disabled={loading}>
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            {viewMode === 'bento' && (
              <button
                className="platform-button platform-button-primary"
                type="button"
                disabled={!selectedPlan || !isDirty || saving}
                onClick={() => void saveFeatures()}
              >
                <Save size={15} aria-hidden="true" />
                <span>{saving ? 'Saving…' : 'Save Feature Access'}</span>
              </button>
            )}
          </>
        }
      />

      {error && <InlineError message={error} />}
      {savedNotice && (
        <div className="platform-success-banner" role="status">
          <Check size={16} aria-hidden="true" />
          <span>{savedNotice}</span>
        </div>
      )}

      {viewMode === 'matrix' && !loading && plans.length > 0 && (
        <section className="platform-matrix-stack" aria-label="Plan module matrix">
          {plans.map((plan) => {
            const validFeatures = sanitizeToCatalog(plan.features)
            const enabledCount = validFeatures.length
            const pctVal = catalog.length > 0 ? Math.min(100, Math.round((enabledCount / catalog.length) * 100)) : 0
            return (
              <article key={plan.id} className="platform-matrix-card">
                <div className="platform-matrix-head">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span className="platform-entity-avatar" aria-hidden="true">
                      {plan.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <strong style={{ fontSize: 16, display: 'block' }}>{plan.name}</strong>
                      <span style={{ fontSize: 12, color: 'var(--pl-muted)' }}>
                        ₹{plan.monthlyPrice}/mo · {plan.subscriberCount} subscriber{plan.subscriberCount === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                  <div style={{ minWidth: 210 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
                      <span style={{ color: 'var(--pl-muted)', fontWeight: 600 }}>Modules enabled</span>
                      <strong>{enabledCount} / {catalog.length}</strong>
                    </div>
                    <div className="platform-progress-track" style={{ height: 6 }} aria-hidden="true">
                      <span className="platform-progress-bar-active" style={{ width: `${pctVal}%` }} />
                    </div>
                  </div>
                </div>
                <div className="platform-matrix-grid">
                  {catalog.map((item) => {
                    const enabled = validFeatures.includes(item.key)
                    return (
                      <div key={item.key} className={`platform-matrix-item${enabled ? ' is-enabled' : ''}`}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--pl-ink)' }}>{item.label}</div>
                          <div style={{ fontSize: 12, color: 'var(--pl-muted)' }}>{item.category}</div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={`Toggle ${item.label} for ${plan.name}`}
                          className={`platform-switch${enabled ? ' is-on' : ''}`}
                          disabled={saving}
                          onClick={async () => {
                            const nextFeatures = enabled
                              ? validFeatures.filter((f) => f !== item.key)
                              : [...validFeatures, item.key]
                            setSaving(true)
                            setError('')
                            setSavedNotice('')
                            try {
                              const updated = await platformApi.updatePlanFeatures(plan.id, nextFeatures)
                              setPlans((cur) => cur.map((p) => (p.id === updated.id ? updated : p)))
                              if (selectedPlanId === updated.id) setDraftFeatures(updated.features)
                              setSavedNotice(`Updated ${item.label} for ${plan.name}.`)
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Unable to update module.')
                            } finally {
                              setSaving(false)
                            }
                          }}
                        />
                      </div>
                    )
                  })}
                </div>
              </article>
            )
          })}
        </section>
      )}

      {/* Top Bento Row: Plan Selector (8 cols) + Entitlement Meter (4 cols) */}
      {viewMode === 'bento' && plans.length > 0 && (
        <section className="platform-bento-grid" aria-label="Plan selection and entitlement summary">
          <div className="platform-bento-card platform-bento-span-8" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span className="platform-bento-icon"><Sliders size={16} aria-hidden="true" /></span>
                <div>
                  <strong style={{ fontSize: 15, display: 'block' }}>Active Plan Configuration</strong>
                  <span className="platform-cell-muted" style={{ marginTop: 0 }}>
                    {selectedPlan?.description || 'Choose a plan to customize module visibility.'}
                  </span>
                </div>
              </div>
              {selectedPlan?.isPopular && (
                <span className="platform-card-chip">
                  <Sparkles size={12} style={{ marginRight: 4 }} aria-hidden="true" />
                  Popular Tier
                </span>
              )}
            </div>

            <div className="platform-tabs" role="tablist" aria-label="Subscription plans">
              {plans.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  role="tab"
                  aria-selected={plan.id === selectedPlanId}
                  className={`platform-tab${plan.id === selectedPlanId ? ' is-active' : ''}`}
                  onClick={() => handleSelectPlan(plan)}
                >
                  <span>{plan.name}</span>
                  <span style={{ opacity: 0.8, fontSize: 12 }}>({plan.features.length})</span>
                </button>
              ))}
            </div>
          </div>

          <div className="platform-bento-card platform-bento-span-4" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="platform-card-label">Enabled Modules</span>
              <span className="platform-card-chip">{enabledPct}%</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <strong className="platform-card-value" style={{ fontSize: 30 }}>{draftFeatures.length}</strong>
              <span className="platform-cell-muted">/ {catalog.length} features</span>
            </div>

            <div className="platform-progress-track" aria-hidden="true">
              <span className="platform-progress-bar-active" style={{ width: `${enabledPct}%` }} />
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="platform-button"
                style={{ flex: 1, height: 34, fontSize: 12.5 }}
                onClick={() => {
                  setSavedNotice('')
                  setDraftFeatures(catalog.map((c) => c.key))
                }}
                disabled={!selectedPlan || draftFeatures.length === catalog.length}
              >
                Enable All
              </button>
              <button
                type="button"
                className="platform-button"
                style={{ flex: 1, height: 34, fontSize: 12.5 }}
                onClick={() => {
                  setSavedNotice('')
                  setDraftFeatures([])
                }}
                disabled={!selectedPlan || draftFeatures.length === 0}
              >
                Clear All
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Bento Grid of Feature Categories */}
      {viewMode === 'bento' && !loading && selectedPlan && (
        <section className="platform-bento-grid" aria-label={`Features for ${selectedPlan.name}`}>
          {groupedCatalog.map(([category, items]) => {
            const meta = CATEGORY_META[category] || { span: 4, icon: Layers }
            const CategoryIcon = meta.icon
            const enabledInCat = items.filter((i) => draftFeatures.includes(i.key)).length

            return (
              <article
                key={category}
                className={`platform-bento-card platform-bento-span-${meta.span}`}
              >
                <div className="platform-bento-head">
                  <div className="platform-bento-title-wrap">
                    <span className="platform-bento-icon">
                      <CategoryIcon size={16} aria-hidden="true" />
                    </span>
                    <h2 className="platform-feature-category-title">{category}</h2>
                  </div>
                  <span className="platform-bento-count">
                    {enabledInCat}/{items.length}
                  </span>
                </div>

                <div className={`platform-bento-items${meta.twoCol ? ' is-two-col' : ''}`}>
                  {items.map((item) => {
                    const enabled = draftFeatures.includes(item.key)
                    return (
                      <div
                        key={item.key}
                        className={`platform-feature-row${enabled ? ' is-enabled' : ''}`}
                        onClick={() => toggleFeature(item.key)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            toggleFeature(item.key)
                          }
                        }}
                        aria-pressed={enabled}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 600, color: '#0b0f1a' }}>
                            {item.label}
                          </div>
                          <div style={{ fontSize: 11.5, color: '#6b7686' }}>{item.key}</div>
                        </div>
                        <span className={`platform-switch${enabled ? ' is-on' : ''}`} aria-hidden="true">
                          <span className="platform-switch-thumb" />
                        </span>
                      </div>
                    )
                  })}
                </div>
              </article>
            )
          })}
        </section>
      )}
    </>
  )
}

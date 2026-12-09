import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Edit3, Plus, RefreshCw, Sparkles, Trash2, X } from 'lucide-react'
import {
  platformApi,
  type PlanUpsertInput,
  type SubscriptionPlan,
} from './platformApi'
import { InlineError, PageHeading, PlatformConfirmDialog, PlatformDialog, StatusBadge } from './components'

interface PlanFormState {
  name: string
  slug: string
  description: string
  monthlyPrice: string
  yearlyPrice: string
  currency: string
  maxUsers: string
  maxProducts: string
  highlights: string[]
  isPopular: boolean
  isActive: boolean
}

const EMPTY_PLAN: PlanFormState = {
  name: '',
  slug: '',
  description: '',
  monthlyPrice: '',
  yearlyPrice: '',
  currency: 'INR',
  maxUsers: '5',
  maxProducts: '500',
  highlights: [],
  isPopular: false,
  isActive: true,
}

function formatPrice(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      maximumFractionDigits: 0,
    }).format(amount)
  } catch {
    return `${currency} ${amount}`
  }
}

export function PlatformPlansPage() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [plansLoading, setPlansLoading] = useState(true)
  const [plansError, setPlansError] = useState('')
  const [billingView, setBillingView] = useState<'monthly' | 'yearly'>('monthly')

  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | 'new' | null>(null)
  const [planForm, setPlanForm] = useState<PlanFormState>(EMPTY_PLAN)
  const [highlightsText, setHighlightsText] = useState('')
  const [planSaving, setPlanSaving] = useState(false)
  const [planFormError, setPlanFormError] = useState('')
  const [confirmDeletePlan, setConfirmDeletePlan] = useState<SubscriptionPlan | null>(null)
  const [deletingPlan, setDeletingPlan] = useState(false)

  const loadPlans = useCallback(async () => {
    setPlansLoading(true)
    setPlansError('')
    try {
      const data = await platformApi.plans()
      setPlans(data.plans)
    } catch (err) {
      setPlansError(err instanceof Error ? err.message : 'Unable to load subscription plans.')
    } finally {
      setPlansLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadPlans()
  }, [loadPlans])

  const openCreatePlan = () => {
    setEditingPlan('new')
    setPlanForm(EMPTY_PLAN)
    setHighlightsText('')
    setPlanFormError('')
  }

  const openEditPlan = (plan: SubscriptionPlan) => {
    setEditingPlan(plan)
    setPlanForm({
      name: plan.name,
      slug: plan.slug,
      description: plan.description,
      monthlyPrice: String(plan.monthlyPrice ?? ''),
      yearlyPrice: String(plan.yearlyPrice ?? ''),
      currency: plan.currency,
      maxUsers: String(plan.maxUsers ?? ''),
      maxProducts: String(plan.maxProducts ?? ''),
      highlights: plan.highlights || [],
      isPopular: plan.isPopular,
      isActive: plan.isActive,
    })
    setHighlightsText((plan.highlights || []).join('\n'))
    setPlanFormError('')
  }

  const submitPlan = async (e: FormEvent) => {
    e.preventDefault()
    if (planSaving) return
    setPlanSaving(true)
    setPlanFormError('')
    const highlights = highlightsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
    const monthlyPrice = Number(planForm.monthlyPrice)
    const yearlyPrice = Number(planForm.yearlyPrice)
    const maxUsers = Number(planForm.maxUsers)
    const maxProducts = Number(planForm.maxProducts)
    if (
      planForm.monthlyPrice.trim() === '' ||
      planForm.yearlyPrice.trim() === '' ||
      !Number.isFinite(monthlyPrice) ||
      !Number.isFinite(yearlyPrice) ||
      monthlyPrice < 0 ||
      yearlyPrice < 0
    ) {
      setPlanFormError('Please enter valid monthly and yearly prices (0 or greater).')
      setPlanSaving(false)
      return
    }
    if (!Number.isInteger(maxUsers) || maxUsers < 1 || !Number.isInteger(maxProducts) || maxProducts < 1) {
      setPlanFormError('Max users and max products must be whole numbers of 1 or greater.')
      setPlanSaving(false)
      return
    }
    const payload: PlanUpsertInput = {
      ...planForm,
      monthlyPrice,
      yearlyPrice,
      maxUsers,
      maxProducts,
      highlights,
    }
    try {
      if (editingPlan === 'new') {
        await platformApi.createPlan(payload)
      } else if (editingPlan) {
        await platformApi.updatePlan(editingPlan.id, payload)
      }
      setEditingPlan(null)
      await loadPlans()
    } catch (err) {
      setPlanFormError(err instanceof Error ? err.message : 'Unable to save plan.')
    } finally {
      setPlanSaving(false)
    }
  }

  const confirmRemovePlan = async () => {
    if (!confirmDeletePlan || deletingPlan) return
    setDeletingPlan(true)
    try {
      await platformApi.deletePlan(confirmDeletePlan.id)
      setConfirmDeletePlan(null)
      await loadPlans()
    } catch (err) {
      setPlansError(err instanceof Error ? err.message : 'Unable to delete plan.')
      setConfirmDeletePlan(null)
    } finally {
      setDeletingPlan(false)
    }
  }

  const totalSubscribers = plans.reduce((sum, p) => sum + (p.subscriberCount || 0), 0)
  const monthlyRevenue = plans.reduce((sum, p) => sum + (p.monthlyPrice || 0) * (p.subscriberCount || 0), 0)
  const avgPerBiz = totalSubscribers > 0 ? Math.round(monthlyRevenue / totalSubscribers) : 0
  const activePlansCount = plans.filter((p) => p.isActive).length

  return (
    <>
      <PageHeading
        eyebrow={<>Platform <span>/</span> <strong>Plans &amp; Features</strong></>}
        title="Plans & Features"
        description="Create pricing tiers, configure capacity limits, and monitor plan revenue."
        action={
          <>
            <button
              className="platform-button"
              type="button"
              onClick={() => void loadPlans()}
              disabled={plansLoading}
            >
              <RefreshCw size={15} className={plansLoading ? 'animate-spin' : ''} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button className="platform-button platform-button-primary" type="button" onClick={openCreatePlan}>
              <Plus size={16} aria-hidden="true" />
              <span>Create Plan</span>
            </button>
          </>
        }
      />

      {plansError && <InlineError message={plansError} />}

      <div className="platform-kpi-grid cols-4">
        <div className="platform-kpi-tile">
          <div className="platform-kpi-copy">
            <span className="platform-kpi-label">Monthly Revenue</span>
            <span className="platform-kpi-value">{formatPrice(monthlyRevenue, 'INR')}</span>
          </div>
        </div>
        <div className="platform-kpi-tile">
          <div className="platform-kpi-copy">
            <span className="platform-kpi-label">Avg. per Business</span>
            <span className="platform-kpi-value">{formatPrice(avgPerBiz, 'INR')}</span>
          </div>
        </div>
        <div className="platform-kpi-tile">
          <div className="platform-kpi-copy">
            <span className="platform-kpi-label">Businesses Subscribed</span>
            <span className="platform-kpi-value">{totalSubscribers.toLocaleString()}</span>
          </div>
        </div>
        <div className="platform-kpi-tile">
          <div className="platform-kpi-copy">
            <span className="platform-kpi-label">Active Plans</span>
            <span className="platform-kpi-value">{activePlansCount} / {plans.length}</span>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginBottom: 14 }}>
        <div className="platform-segmented" role="group" aria-label="Billing cycle display">
          <button
            type="button"
            className={billingView === 'monthly' ? 'is-active' : ''}
            onClick={() => setBillingView('monthly')}
          >
            Monthly
          </button>
          <button
            type="button"
            className={billingView === 'yearly' ? 'is-active' : ''}
            onClick={() => setBillingView('yearly')}
          >
            Yearly
          </button>
        </div>
      </div>

      <section className="platform-plan-grid" aria-label="Subscription plans">
        {plans.map((plan) => {
          const planRev = (plan.monthlyPrice || 0) * (plan.subscriberCount || 0)
          const sharePct = monthlyRevenue > 0 ? Math.round((planRev / monthlyRevenue) * 100) : 0
          const highlights = Array.isArray(plan.highlights) ? plan.highlights : []
          const features = Array.isArray(plan.features) ? plan.features : []
          return (
            <article
              key={plan.id}
              className={`platform-plan-card${plan.isPopular ? ' is-popular' : ''}`}
            >
              <div className="platform-card-top">
                <div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 19, overflowWrap: 'anywhere' }}>{plan.name}</strong>
                    {plan.isPopular && (
                      <span className="platform-card-chip">
                        <Sparkles size={12} style={{ marginRight: 4 }} aria-hidden="true" />
                        Most popular
                      </span>
                    )}
                  </div>
                  <span className="platform-cell-muted">{plan.slug}</span>
                </div>
                <StatusBadge status={plan.isActive ? 'active' : 'inactive'} />
              </div>

              <p className="platform-card-detail" style={{ margin: 0 }}>
                {plan.description || 'No description provided.'}
              </p>

              <div className="platform-plan-price">
                <strong>{formatPrice(billingView === 'monthly' ? plan.monthlyPrice : plan.yearlyPrice, plan.currency)}</strong>
                <span>/ {billingView === 'monthly' ? 'month' : 'year'}</span>
              </div>

                <div className="platform-plan-meta">
                <span className="platform-meta-pill">{plan.maxUsers} users</span>
                <span className="platform-meta-pill">{plan.maxProducts.toLocaleString()} products</span>
                <span className="platform-meta-pill">{features.length} features</span>
                <span className="platform-meta-pill">{plan.subscriberCount} subscribers</span>
              </div>

              {highlights.length > 0 && (
                <ul style={{ margin: '2px 0 0', paddingLeft: 18, fontSize: 12.5, color: 'var(--pl-slate)', display: 'grid', gap: 4 }}>
                  {highlights.slice(0, 4).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                  {highlights.length > 4 && (
                    <li style={{ color: 'var(--pl-muted)', listStyle: 'none', marginLeft: -18 }}>
                      +{highlights.length - 4} more on landing page
                    </li>
                  )}
                </ul>
              )}

              <div style={{ padding: '10px 12px', borderRadius: 12, background: 'var(--pl-bg)', border: '1px solid var(--pl-border)', fontSize: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ color: 'var(--pl-muted)' }}>{plan.subscriberCount} businesses</span>
                  <strong>{formatPrice(planRev, plan.currency)}/mo</strong>
                </div>
                <div className="platform-progress-track" style={{ height: 6 }} aria-hidden="true">
                  <span className="platform-progress-bar-active" style={{ width: `${sharePct}%` }} />
                </div>
                <div style={{ marginTop: 4, fontSize: 12, color: 'var(--pl-muted)' }}>
                  {sharePct}% of platform revenue
                </div>
              </div>

              <div style={{ marginTop: 'auto', display: 'flex', gap: 8, paddingTop: 6 }}>
                <button
                  type="button"
                  className="platform-button platform-button-primary"
                  style={{ flex: 1 }}
                  onClick={() => openEditPlan(plan)}
                >
                  <Edit3 size={14} aria-hidden="true" />
                  <span>Edit Plan</span>
                </button>
                <button
                  type="button"
                  className="platform-button"
                  onClick={() => setConfirmDeletePlan(plan)}
                  disabled={plan.subscriberCount > 0}
                  title={plan.subscriberCount > 0 ? 'Reassign subscribers before deleting' : 'Delete plan'}
                  aria-label={`Delete ${plan.name}`}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            </article>
          )
        })}
      </section>

      {editingPlan && (
        <PlatformDialog onClose={() => setEditingPlan(null)} disabled={planSaving} ariaLabelledBy="plan-editor-title">
          <div className="platform-dialog-header">
            <div>
              <h2 id="plan-editor-title">{editingPlan === 'new' ? 'Create Subscription Plan' : `Edit ${editingPlan.name}`}</h2>
              <p className="platform-dialog-copy">
                Configure pricing, capacity limits, and visibility. Feature access is managed in Feature Control.
              </p>
            </div>
            <button className="platform-button" type="button" onClick={() => setEditingPlan(null)} disabled={planSaving} aria-label="Close dialog">
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <form className="platform-dialog-form" onSubmit={submitPlan}>
            <div className="platform-dialog-body">
              <div className="platform-form-grid">
                <label className="platform-field">
                  Plan Name
                  <input
                    type="text"
                    value={planForm.name}
                    onChange={(e) => setPlanForm((f) => ({ ...f, name: e.target.value }))}
                    required
                    minLength={2}
                    maxLength={80}
                  />
                </label>

                <label className="platform-field">
                  Slug
                  <input
                    type="text"
                    value={planForm.slug || ''}
                    onChange={(e) => setPlanForm((f) => ({ ...f, slug: e.target.value }))}
                    placeholder="auto-generated if blank"
                    maxLength={60}
                  />
                </label>

                <label className="platform-field platform-field-full">
                  Description
                  <input
                    type="text"
                    value={planForm.description}
                    onChange={(e) => setPlanForm((f) => ({ ...f, description: e.target.value }))}
                    maxLength={300}
                  />
                </label>

                <label className="platform-field">
                  Monthly Price
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={planForm.monthlyPrice}
                    onChange={(e) => setPlanForm((f) => ({ ...f, monthlyPrice: e.target.value }))}
                    required
                  />
                </label>

                <label className="platform-field">
                  Yearly Price
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={planForm.yearlyPrice}
                    onChange={(e) => setPlanForm((f) => ({ ...f, yearlyPrice: e.target.value }))}
                    required
                  />
                </label>

                <label className="platform-field">
                  Currency (3-letter)
                  <input
                    type="text"
                    maxLength={3}
                    value={planForm.currency}
                    onChange={(e) => setPlanForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))}
                    required
                  />
                </label>

                <label className="platform-field">
                  Max Users
                  <input
                    type="number"
                    min={1}
                    value={planForm.maxUsers}
                    onChange={(e) => setPlanForm((f) => ({ ...f, maxUsers: e.target.value }))}
                    required
                  />
                </label>

                <label className="platform-field">
                  Max Products
                  <input
                    type="number"
                    min={1}
                    value={planForm.maxProducts}
                    onChange={(e) => setPlanForm((f) => ({ ...f, maxProducts: e.target.value }))}
                    required
                  />
                </label>

                <div className="platform-field" style={{ justifyContent: 'flex-end', gap: 10 }}>
                  <label className="platform-checkbox-pill">
                    <input
                      type="checkbox"
                      checked={planForm.isPopular}
                      onChange={(e) => setPlanForm((f) => ({ ...f, isPopular: e.target.checked }))}
                    />
                    <span>Mark as Popular</span>
                  </label>
                  <label className="platform-checkbox-pill">
                    <input
                      type="checkbox"
                      checked={planForm.isActive}
                      onChange={(e) => setPlanForm((f) => ({ ...f, isActive: e.target.checked }))}
                    />
                    <span>Plan Active</span>
                  </label>
                </div>

                <label className="platform-field platform-field-full">
                  Landing Page Highlights (one per line)
                  <textarea
                    rows={4}
                    value={highlightsText}
                    onChange={(e) => setHighlightsText(e.target.value)}
                    placeholder={'Up to 2,500 active SKUs\n1 warehouse location\nBarcode & QR scanning'}
                    style={{ resize: 'vertical', minHeight: 88, padding: '10px 12px', fontFamily: 'inherit', fontSize: 13.5, borderRadius: 12, border: '1px solid var(--pl-border-strong)', background: 'var(--pl-surface)', color: 'var(--pl-ink)' }}
                  />
                </label>
              </div>

              {planFormError && <div style={{ marginTop: 14 }}><InlineError message={planFormError} /></div>}
            </div>

            <div className="platform-dialog-actions">
              <button className="platform-button" type="button" onClick={() => setEditingPlan(null)} disabled={planSaving}>
                Cancel
              </button>
              <button className="platform-button platform-button-primary" type="submit" disabled={planSaving}>
                {planSaving ? 'Saving…' : editingPlan === 'new' ? 'Create Plan' : 'Save Changes'}
              </button>
            </div>
          </form>
        </PlatformDialog>
      )}

      <PlatformConfirmDialog
        open={Boolean(confirmDeletePlan)}
        title={`Delete ${confirmDeletePlan?.name ?? 'plan'}?`}
        message={`Deleting the "${confirmDeletePlan?.name ?? ''}" plan cannot be undone. Businesses currently assigned to it must be reassigned first.`}
        confirmLabel="Delete plan"
        loading={deletingPlan}
        onCancel={() => setConfirmDeletePlan(null)}
        onConfirm={() => void confirmRemovePlan()}
      />
    </>
  )
}

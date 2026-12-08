import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CreditCard, Edit3, Layers, Plus, RefreshCw, Search, Sparkles, Trash2, X } from 'lucide-react'
import {
  platformApi,
  type BillingCycle,
  type BusinessSubscriptionItem,
  type PlatformPage,
  type PlanUpsertInput,
  type SubscriptionPlan,
  type SubscriptionStatus,
} from './platformApi'
import { InlineError, PageHeading, Pagination, PlatformConfirmDialog, PlatformDialog, PlatformSelect, StatusBadge, TableState } from './components'
import { displayIndustry, formatDate } from './platformUtils'

const SUB_STATUSES: SubscriptionStatus[] = ['active', 'trialing', 'past_due', 'cancelled']
const PAGE_SIZE = 20

const EMPTY_PLAN: PlanUpsertInput = {
  name: '',
  slug: '',
  description: '',
  monthlyPrice: 0,
  yearlyPrice: 0,
  currency: 'INR',
  maxUsers: 5,
  maxProducts: 500,
  isPopular: false,
  isActive: true,
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'B'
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

export function PlatformSubscriptionsPage({
  initialTab = 'subscriptions',
}: {
  initialTab?: 'subscriptions' | 'plans'
}) {
  const [tab, setTab] = useState<'subscriptions' | 'plans'>(initialTab)

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  // Subscriptions state
  const [subs, setSubs] = useState<PlatformPage<BusinessSubscriptionItem> | null>(null)
  const [subsLoading, setSubsLoading] = useState(true)
  const [subsError, setSubsError] = useState('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [planFilter, setPlanFilter] = useState('')
  const [page, setPage] = useState(1)

  // Plans state
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [plansLoading, setPlansLoading] = useState(true)
  const [plansError, setPlansError] = useState('')
  const [billingView, setBillingView] = useState<'monthly' | 'yearly'>('monthly')

  // Assign subscription modal
  const [assignTarget, setAssignTarget] = useState<BusinessSubscriptionItem | null>(null)
  const [assignPlanId, setAssignPlanId] = useState('')
  const [assignStatus, setAssignStatus] = useState<SubscriptionStatus>('active')
  const [assignCycle, setAssignCycle] = useState<BillingCycle>('monthly')
  const [assignEndsAt, setAssignEndsAt] = useState('')
  const [assignNotes, setAssignNotes] = useState('')
  const [assignSaving, setAssignSaving] = useState(false)
  const [assignError, setAssignError] = useState('')

  // Plan editor modal
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | 'new' | null>(null)
  const [planForm, setPlanForm] = useState<PlanUpsertInput>(EMPTY_PLAN)
  const [planSaving, setPlanSaving] = useState(false)
  const [planFormError, setPlanFormError] = useState('')
  const [confirmDeletePlan, setConfirmDeletePlan] = useState<SubscriptionPlan | null>(null)
  const [deletingPlan, setDeletingPlan] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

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

  const loadSubscriptions = useCallback(async () => {
    setSubsLoading(true)
    setSubsError('')
    try {
      const data = await platformApi.subscriptions({
        page,
        limit: PAGE_SIZE,
        q: query,
        status: statusFilter,
        planId: planFilter,
      })
      setSubs(data)
    } catch (err) {
      setSubsError(err instanceof Error ? err.message : 'Unable to load business subscriptions.')
    } finally {
      setSubsLoading(false)
    }
  }, [page, query, statusFilter, planFilter])

  useEffect(() => {
    void loadPlans()
  }, [loadPlans])

  useEffect(() => {
    void loadSubscriptions()
  }, [loadSubscriptions])

  const openAssignModal = (item: BusinessSubscriptionItem) => {
    setAssignTarget(item)
    setAssignPlanId(item.subscription?.plan.id || plans[0]?.id || '')
    setAssignStatus(item.subscription?.status || 'active')
    setAssignCycle(item.subscription?.billingCycle || 'monthly')
    setAssignEndsAt(item.subscription?.endsAt ? item.subscription.endsAt.slice(0, 10) : '')
    setAssignNotes(item.subscription?.notes || '')
    setAssignError('')
  }

  const submitAssignment = async (e: FormEvent) => {
    e.preventDefault()
    if (!assignTarget || assignSaving) return
    setAssignSaving(true)
    setAssignError('')
    try {
      await platformApi.assignSubscription(assignTarget.businessId, {
        planId: assignPlanId,
        status: assignStatus,
        billingCycle: assignCycle,
        endsAt: assignEndsAt || null,
        notes: assignNotes,
      })
      setAssignTarget(null)
      await Promise.all([loadSubscriptions(), loadPlans()])
    } catch (err) {
      setAssignError(err instanceof Error ? err.message : 'Unable to update subscription.')
    } finally {
      setAssignSaving(false)
    }
  }

  const openCreatePlan = () => {
    setEditingPlan('new')
    setPlanForm(EMPTY_PLAN)
    setPlanFormError('')
  }

  const openEditPlan = (plan: SubscriptionPlan) => {
    setEditingPlan(plan)
    setPlanForm({
      name: plan.name,
      slug: plan.slug,
      description: plan.description,
      monthlyPrice: plan.monthlyPrice,
      yearlyPrice: plan.yearlyPrice,
      currency: plan.currency,
      maxUsers: plan.maxUsers,
      maxProducts: plan.maxProducts,
      isPopular: plan.isPopular,
      isActive: plan.isActive,
    })
    setPlanFormError('')
  }

  const submitPlan = async (e: FormEvent) => {
    e.preventDefault()
    if (planSaving) return
    setPlanSaving(true)
    setPlanFormError('')
    try {
      if (editingPlan === 'new') {
        await platformApi.createPlan(planForm)
      } else if (editingPlan) {
        await platformApi.updatePlan(editingPlan.id, planForm)
      }
      setEditingPlan(null)
      await Promise.all([loadPlans(), loadSubscriptions()])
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

  const hasFilters = Boolean(search || statusFilter || planFilter)

  return (
    <>
      <PageHeading
        eyebrow={<>Platform <span>/</span> <strong>Subscriptions</strong></>}
        title="Subscriptions & Plans"
        description="Track which businesses subscribe to each plan and create or edit pricing tiers."
        action={
          <>
            <button
              className="platform-button"
              type="button"
              onClick={() => {
                void loadSubscriptions()
                void loadPlans()
              }}
              disabled={subsLoading || plansLoading}
            >
              <RefreshCw size={15} className={subsLoading || plansLoading ? 'animate-spin' : ''} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button className="platform-button platform-button-primary" type="button" onClick={openCreatePlan}>
              <Plus size={16} aria-hidden="true" />
              <span>Create Plan</span>
            </button>
          </>
        }
      />

      <div className="platform-tabs" role="tablist" aria-label="Subscription views">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'subscriptions'}
          className={`platform-tab${tab === 'subscriptions' ? ' is-active' : ''}`}
          onClick={() => setTab('subscriptions')}
        >
          <CreditCard size={15} aria-hidden="true" />
          <span>Business Subscriptions</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'plans'}
          className={`platform-tab${tab === 'plans' ? ' is-active' : ''}`}
          onClick={() => setTab('plans')}
        >
          <Layers size={15} aria-hidden="true" />
          <span>Plans &amp; Features ({plans.length})</span>
        </button>
      </div>

      {tab === 'subscriptions' && (
        <section className="platform-panel" aria-label="Business subscriptions">
          <div className="platform-toolbar">
            <div className="platform-search-wrap">
              <Search size={16} className="platform-search-icon" aria-hidden="true" />
              <input
                type="search"
                aria-label="Search businesses or owners"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search business, owner, or email…"
                maxLength={120}
              />
            </div>
            <PlatformSelect
              ariaLabel="Filter by subscription status"
              value={statusFilter}
              onChange={(value) => {
                setStatusFilter(value)
                setPage(1)
              }}
              options={[
                { value: '', label: 'All statuses' },
                ...SUB_STATUSES.map((s) => ({ value: s, label: displayIndustry(s) })),
                { value: 'unassigned', label: 'Unassigned' },
              ]}
            />
            <PlatformSelect
              ariaLabel="Filter by plan"
              value={planFilter}
              onChange={(value) => {
                setPlanFilter(value)
                setPage(1)
              }}
              options={[
                { value: '', label: 'All plans' },
                ...plans.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
            {hasFilters && (
              <button
                type="button"
                className="platform-button"
                onClick={() => {
                  setSearch('')
                  setQuery('')
                  setStatusFilter('')
                  setPlanFilter('')
                  setPage(1)
                }}
              >
                Clear
              </button>
            )}
          </div>

          <div className="platform-table-wrap">
            <table className="platform-table">
              <thead>
                <tr>
                  <th scope="col">Business</th>
                  <th scope="col">Subscriber / Owner</th>
                  <th scope="col">Plan</th>
                  <th scope="col">Billing</th>
                  <th scope="col">Status</th>
                  <th scope="col">Renewal / Ends</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {subs?.items.map((item) => (
                  <tr key={item.businessId}>
                    <td className="platform-cell-block" data-label="Business">
                      <div className="platform-row-entity">
                        <span className="platform-row-avatar" aria-hidden="true">{initials(item.businessName)}</span>
                        <span className="platform-cell-primary">
                          {item.businessName}
                          <span className="platform-cell-muted">{displayIndustry(item.industry)}</span>
                        </span>
                      </div>
                    </td>
                    <td className="platform-cell-block" data-label="Subscriber / Owner">
                      {item.owner ? (
                        <span className="platform-cell-primary">
                          {item.owner.name}
                          <span className="platform-cell-muted">{item.owner.email}</span>
                        </span>
                      ) : (
                        <span className="platform-cell-muted">No owner</span>
                      )}
                    </td>
                    <td data-label="Plan">
                      {item.subscription ? (
                        <span className="platform-cell-primary">
                          {item.subscription.plan.name}
                          <span className="platform-cell-muted">
                            {formatPrice(
                              item.subscription.billingCycle === 'yearly'
                                ? item.subscription.plan.yearlyPrice
                                : item.subscription.plan.monthlyPrice,
                              item.subscription.plan.currency,
                            )} / {item.subscription.billingCycle === 'yearly' ? 'yr' : 'mo'}
                          </span>
                        </span>
                      ) : (
                        <span className="platform-cell-muted" style={{ whiteSpace: 'nowrap' }}>No plan assigned</span>
                      )}
                    </td>
                    <td data-label="Billing" style={{ textTransform: 'capitalize' }}>
                      {item.subscription?.billingCycle || '—'}
                    </td>
                    <td data-label="Status">
                      <StatusBadge status={item.subscription?.status || 'unassigned'} />
                    </td>
                    <td data-label="Renewal / Ends">
                      {item.subscription?.endsAt ? formatDate(item.subscription.endsAt) : 'Auto / Ongoing'}
                    </td>
                    <td className="platform-cell-block" data-label="Action">
                      <button
                        type="button"
                        className="platform-button platform-button-dark"
                        onClick={() => openAssignModal(item)}
                      >
                        {item.subscription ? 'Change Plan' : 'Assign Plan'}
                      </button>
                    </td>
                  </tr>
                ))}
                <TableState
                  loading={subsLoading}
                  error={subsError}
                  empty={!subsLoading && !subsError && subs?.items.length === 0}
                  columns={7}
                  emptyTitle={hasFilters ? 'No subscriptions match your current filters.' : 'No businesses found.'}
                  emptyAction={
                    hasFilters ? (
                      <button
                        type="button"
                        className="platform-button"
                        onClick={() => {
                          setSearch('')
                          setQuery('')
                          setStatusFilter('')
                          setPlanFilter('')
                          setPage(1)
                        }}
                      >
                        Clear filters
                      </button>
                    ) : undefined
                  }
                />
              </tbody>
            </table>
          </div>
          {subs && <Pagination meta={subs.meta} loading={subsLoading} onPageChange={setPage} />}
        </section>
      )}

      {tab === 'plans' && (
        <>
          {plansError && <InlineError message={plansError} />}
          {(() => {
            const totalSubscribers = plans.reduce((sum, p) => sum + (p.subscriberCount || 0), 0)
            const monthlyRevenue = plans.reduce((sum, p) => sum + (p.monthlyPrice || 0) * (p.subscriberCount || 0), 0)
            const avgPerBiz = totalSubscribers > 0 ? Math.round(monthlyRevenue / totalSubscribers) : 0
            const activePlansCount = plans.filter((p) => p.isActive).length

            return (
              <>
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

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <span style={{ fontSize: 12.5, color: 'var(--pl-muted)', fontWeight: 600 }}>
                    {plans.length} plan{plans.length === 1 ? '' : 's'}
                  </span>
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
              </>
            )
          })()}

          <section className="platform-plan-grid" aria-label="Subscription plans">
            {plans.map((plan) => {
              const totalRev = plans.reduce((sum, p) => sum + (p.monthlyPrice || 0) * (p.subscriberCount || 0), 0)
              const planRev = (plan.monthlyPrice || 0) * (plan.subscriberCount || 0)
              const sharePct = totalRev > 0 ? Math.round((planRev / totalRev) * 100) : 0
              return (
              <article
                key={plan.id}
                className={`platform-plan-card${plan.isPopular ? ' is-popular' : ''}`}
              >
                <div className="platform-card-top">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 19 }}>{plan.name}</strong>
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
                  <span className="platform-meta-pill">{plan.features.length} features</span>
                  <span className="platform-meta-pill">{plan.subscriberCount} subscribers</span>
                </div>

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
        </>
      )}

      {/* Assign / Update Business Subscription Modal */}
      {assignTarget && (
        <PlatformDialog onClose={() => setAssignTarget(null)} disabled={assignSaving} ariaLabelledBy="assign-sub-title">
            <div className="platform-dialog-header">
              <div>
                <h2 id="assign-sub-title">Manage Subscription</h2>
                <p className="platform-dialog-copy">
                  Assign or update subscription plan for <strong>{assignTarget.businessName}</strong>.
                </p>
              </div>
              <button className="platform-button" type="button" onClick={() => setAssignTarget(null)} disabled={assignSaving} aria-label="Close dialog">
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <form className="platform-dialog-form" onSubmit={submitAssignment}>
              <div className="platform-dialog-body">
              <div className="platform-form-grid">
                <label className="platform-field platform-field-full">
                  Plan
                  <PlatformSelect
                    ariaLabel="Plan"
                    value={assignPlanId}
                    onChange={setAssignPlanId}
                    required
                    options={plans.map((p) => ({
                      value: p.id,
                      label: `${p.name} (${formatPrice(p.monthlyPrice, p.currency)}/mo)`,
                    }))}
                  />
                </label>

                <label className="platform-field">
                  Status
                  <PlatformSelect
                    ariaLabel="Status"
                    value={assignStatus}
                    onChange={(value) => setAssignStatus(value as SubscriptionStatus)}
                    options={SUB_STATUSES.map((s) => ({ value: s, label: displayIndustry(s) }))}
                  />
                </label>

                <label className="platform-field">
                  Billing Cycle
                  <PlatformSelect
                    ariaLabel="Billing Cycle"
                    value={assignCycle}
                    onChange={(value) => setAssignCycle(value as BillingCycle)}
                    options={[
                      { value: 'monthly', label: 'Monthly' },
                      { value: 'yearly', label: 'Yearly' },
                    ]}
                  />
                </label>

                <label className="platform-field">
                  End / Renewal Date (optional)
                  <input type="date" value={assignEndsAt} onChange={(e) => setAssignEndsAt(e.target.value)} />
                </label>

                <label className="platform-field">
                  Notes (optional)
                  <input
                    type="text"
                    value={assignNotes}
                    onChange={(e) => setAssignNotes(e.target.value)}
                    placeholder="Invoice ref or custom note"
                    maxLength={500}
                  />
                </label>
              </div>

              {assignError && <div style={{ marginTop: 14 }}><InlineError message={assignError} /></div>}
              </div>

              <div className="platform-dialog-actions">
                <button className="platform-button" type="button" onClick={() => setAssignTarget(null)} disabled={assignSaving}>
                  Cancel
                </button>
                <button className="platform-button platform-button-primary" type="submit" disabled={assignSaving}>
                  {assignSaving ? 'Saving…' : 'Save Subscription'}
                </button>
              </div>
            </form>
        </PlatformDialog>
      )}

      {/* Create / Edit Plan Modal */}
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
                    onChange={(e) => setPlanForm((f) => ({ ...f, monthlyPrice: Number(e.target.value) }))}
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
                    onChange={(e) => setPlanForm((f) => ({ ...f, yearlyPrice: Number(e.target.value) }))}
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
                    onChange={(e) => setPlanForm((f) => ({ ...f, maxUsers: Number(e.target.value) }))}
                    required
                  />
                </label>

                <label className="platform-field">
                  Max Products
                  <input
                    type="number"
                    min={1}
                    value={planForm.maxProducts}
                    onChange={(e) => setPlanForm((f) => ({ ...f, maxProducts: Number(e.target.value) }))}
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

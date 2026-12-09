import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { RefreshCw, Search, X } from 'lucide-react'
import {
  platformApi,
  type BillingCycle,
  type BusinessSubscriptionItem,
  type PlatformPage,
  type SubscriptionPlan,
  type SubscriptionStatus,
} from './platformApi'
import { InlineError, PageHeading, Pagination, PlatformDialog, PlatformSelect, StatusBadge, TableState } from './components'
import { displayIndustry, formatDate } from './platformUtils'

const SUB_STATUSES: SubscriptionStatus[] = ['active', 'trialing', 'past_due', 'cancelled']
const PAGE_SIZE = 20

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

export function PlatformSubscriptionsPage() {
  const [subs, setSubs] = useState<PlatformPage<BusinessSubscriptionItem> | null>(null)
  const [subsLoading, setSubsLoading] = useState(true)
  const [subsError, setSubsError] = useState('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [planFilter, setPlanFilter] = useState('')
  const [page, setPage] = useState(1)

  const [plans, setPlans] = useState<SubscriptionPlan[]>([])

  // Assign subscription modal
  const [assignTarget, setAssignTarget] = useState<BusinessSubscriptionItem | null>(null)
  const [assignPlanId, setAssignPlanId] = useState('')
  const [assignStatus, setAssignStatus] = useState<SubscriptionStatus>('active')
  const [assignCycle, setAssignCycle] = useState<BillingCycle>('monthly')
  const [assignEndsAt, setAssignEndsAt] = useState('')
  const [assignNotes, setAssignNotes] = useState('')
  const [assignSaving, setAssignSaving] = useState(false)
  const [assignError, setAssignError] = useState('')

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const loadPlans = useCallback(async () => {
    try {
      const data = await platformApi.plans()
      setPlans(data.plans)
    } catch {
      // Plans list is supplementary for filters and assignment dropdown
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
      await loadSubscriptions()
    } catch (err) {
      setAssignError(err instanceof Error ? err.message : 'Unable to update subscription.')
    } finally {
      setAssignSaving(false)
    }
  }

  const hasFilters = Boolean(search || statusFilter || planFilter)

  return (
    <>
      <PageHeading
        eyebrow={<>Platform <span>/</span> <strong>Business Subscriptions</strong></>}
        title="Business Subscriptions"
        description="Track active business subscriptions, billing cycles, and assign or change plans."
        action={
          <button
            className="platform-button"
            type="button"
            onClick={() => void loadSubscriptions()}
            disabled={subsLoading}
          >
            <RefreshCw size={15} className={subsLoading ? 'animate-spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        }
      />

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
                <th scope="col" className="platform-col-actions">Action</th>
              </tr>
            </thead>
            <tbody>
              {subs?.items.map((item) => (
                <tr key={item.businessId}>
                  <td className="platform-cell-block" data-label="Business">
                    <div className="platform-row-entity">
                      <span className="platform-row-avatar" aria-hidden="true">{initials(item.businessName)}</span>
                      <span className="platform-cell-primary" style={{ minWidth: 0 }}>
                        <span className="platform-cell-truncate" title={item.businessName}>{item.businessName}</span>
                        <span className="platform-cell-muted">{displayIndustry(item.industry)}</span>
                      </span>
                    </div>
                  </td>
                  <td className="platform-cell-block" data-label="Subscriber / Owner">
                    {item.owner ? (
                      <span className="platform-cell-primary" style={{ minWidth: 0 }}>
                        {item.owner.name}
                        <span className="platform-cell-muted platform-email-text" title={item.owner.email}>{item.owner.email}</span>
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
                  <td className="platform-cell-nowrap" data-label="Billing" style={{ textTransform: 'capitalize' }}>
                    {item.subscription?.billingCycle || '—'}
                  </td>
                  <td className="platform-cell-nowrap" data-label="Status">
                    <StatusBadge status={item.subscription?.status || 'unassigned'} />
                  </td>
                  <td className="platform-cell-nowrap" data-label="Renewal / Ends">
                    {item.subscription?.endsAt ? formatDate(item.subscription.endsAt) : 'Auto / Ongoing'}
                  </td>
                  <td className="platform-cell-block platform-col-actions" data-label="Action">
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
    </>
  )
}

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Mail,
  PauseCircle,
  RefreshCw,
  Search,
  ShieldOff,
  Sparkles,
  Users,
} from 'lucide-react'
import {
  platformApi,
  type BusinessSubscriptionItem,
  type PlatformBusiness,
  type PlatformOverview,
} from './platformApi'
import { InlineError, PageHeading, StatusBadge } from './components'
import { displayIndustry, formatDate } from './platformUtils'

function assertOverview(value: PlatformOverview): PlatformOverview {
  const counts = [
    value?.businesses?.total,
    value?.businesses?.active,
    value?.businesses?.suspended,
    value?.businesses?.deactivated,
    value?.businesses?.createdThisMonth,
    value?.businessAdmins?.total,
    value?.businessAdmins?.active,
    value?.businessAdmins?.inactive,
    value?.salespeople?.total,
    value?.salespeople?.active,
    value?.salespeople?.pending,
    value?.salespeople?.inactive,
  ]
  if (!counts.every((count) => Number.isInteger(count) && count >= 0)) {
    throw new Error('The server returned invalid dashboard metrics. Refresh the page or contact support.')
  }
  return value
}

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'B'
  )
}

export function PlatformDashboardPage() {
  const navigate = useNavigate()
  const [overview, setOverview] = useState<PlatformOverview | null>(null)
  const [businesses, setBusinesses] = useState<PlatformBusiness[]>([])
  const [subscriptions, setSubscriptions] = useState<BusinessSubscriptionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended' | 'deactivated'>('all')
  const [search, setSearch] = useState('')

  const loadOverview = useCallback(async (force = false) => {
    setLoading(true)
    setError('')
    try {
      const [ov, bizPage, subPage] = await Promise.all([
        platformApi.overview({ force }),
        platformApi.businesses({ page: 1, limit: 25 }, { force }).catch(() => ({ items: [], meta: { page: 1, limit: 25, total: 0, pages: 1 } })),
        platformApi.subscriptions({ page: 1, limit: 50 }, { force }).catch(() => ({ items: [], meta: { page: 1, limit: 50, total: 0, pages: 1 } })),
      ])
      setOverview(assertOverview(ov))
      setBusinesses(bizPage.items || [])
      setSubscriptions(subPage.items || [])
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load platform metrics.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadOverview(false)
  }, [loadOverview])

  useEffect(() => {
    const onDataChanged = () => void loadOverview(true)
    window.addEventListener('stockroom:data-changed', onDataChanged)
    return () => window.removeEventListener('stockroom:data-changed', onDataChanged)
  }, [loadOverview])

  const activeSubsCount = useMemo(
    () => subscriptions.filter((s) => s.subscription?.status === 'active' || s.subscription?.status === 'trialing').length,
    [subscriptions],
  )
  const expiringSoonCount = useMemo(
    () =>
      subscriptions.filter((s) => {
        const endsAt = s.subscription?.endsAt
        if (!endsAt) return false
        const diffDays = (new Date(endsAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
        return diffDays >= 0 && diffDays <= 30
      }).length,
    [subscriptions],
  )

  const filteredBusinesses = useMemo(() => {
    const term = search.trim().toLowerCase()
    return businesses.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false
      if (!term) return true
      return (
        b.name.toLowerCase().includes(term) ||
        b.id.toLowerCase().includes(term) ||
        (b.businessAdmin?.email || '').toLowerCase().includes(term) ||
        (b.businessAdmin?.name || '').toLowerCase().includes(term)
      )
    })
  }, [businesses, statusFilter, search])

  const row1Cards = overview
    ? [
        { label: 'Total Businesses', value: overview.businesses.total, icon: Building2, tone: '' },
        { label: 'Active Businesses', value: overview.businesses.active, icon: CheckCircle2, tone: 'is-success' },
        { label: 'Suspended', value: overview.businesses.suspended, icon: PauseCircle, tone: 'is-warn' },
        { label: 'Deactivated', value: overview.businesses.deactivated, icon: ShieldOff, tone: 'is-muted' },
        { label: 'New This Month', value: overview.businesses.createdThisMonth, icon: Sparkles, tone: '' },
      ]
    : []

  const row2Cards = overview
    ? [
        { label: 'Active Subscriptions', value: activeSubsCount, icon: CreditCard, tone: 'is-success' },
        { label: 'Expiring Within 30 Days', value: expiringSoonCount, icon: CalendarClock, tone: 'is-warn' },
        { label: 'Registered Business Admins', value: overview.businessAdmins.total, icon: Users, tone: '' },
      ]
    : []

  return (
    <>
      <PageHeading
        title="Platform Overview"
        description="Real-time health, provisioning, and tenant activity across all StockRoom workspaces."
        action={
          <>
            <button
              className="platform-button"
              type="button"
              onClick={() => void loadOverview(true)}
              disabled={loading}
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <Link className="platform-button platform-button-primary" to="/super-admin/businesses" style={{ textDecoration: 'none' }}>
              <span>Manage Businesses</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </>
        }
      />

      {error && <InlineError message={error} />}

      {loading && !overview ? (
        <div className="platform-kpi-grid cols-5" aria-busy="true">
          {Array.from({ length: 5 }).map((_, index) => (
            <div className="platform-kpi-tile" key={index}>
              <div className="platform-skeleton platform-skeleton-title" style={{ width: '100%' }} />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="platform-kpi-grid cols-5">
            {row1Cards.map(({ label, value, icon: Icon, tone }) => (
              <div className="platform-kpi-tile" key={label}>
                <div className={`platform-kpi-icon-box ${tone}`}>
                  <Icon size={19} aria-hidden="true" />
                </div>
                <div className="platform-kpi-copy">
                  <span className="platform-kpi-value">{value.toLocaleString()}</span>
                  <span className="platform-kpi-label">{label}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="platform-kpi-grid cols-3">
            {row2Cards.map(({ label, value, icon: Icon, tone }) => (
              <div className="platform-kpi-tile" key={label}>
                <div className={`platform-kpi-icon-box ${tone}`}>
                  <Icon size={19} aria-hidden="true" />
                </div>
                <div className="platform-kpi-copy">
                  <span className="platform-kpi-value">{value.toLocaleString()}</span>
                  <span className="platform-kpi-label">{label}</span>
                </div>
              </div>
            ))}
          </div>

          <section className="platform-panel" aria-label="Businesses overview">
            <div className="platform-panel-header" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, borderBottom: '1px solid var(--pl-border)' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 16 }}>Businesses</h2>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--pl-muted)' }}>
                  {overview?.businesses.total ?? businesses.length} businesses on the platform
                </p>
              </div>
              <Link
                to="/super-admin/businesses"
                className="platform-button"
                style={{ textDecoration: 'none' }}
              >
                <span>View all</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <div className="platform-toolbar" style={{ padding: '12px 18px', borderBottom: '1px solid var(--pl-border)' }}>
              <div className="platform-filter-pills">
                {[
                  { key: 'all' as const, label: 'All', count: businesses.length },
                  { key: 'active' as const, label: 'Active', count: businesses.filter((b) => b.status === 'active').length },
                  { key: 'suspended' as const, label: 'Suspended', count: businesses.filter((b) => b.status === 'suspended').length },
                  { key: 'deactivated' as const, label: 'Deactivated', count: businesses.filter((b) => b.status === 'deactivated').length },
                ].map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    className={`platform-filter-pill${statusFilter === pill.key ? ' is-active' : ''}`}
                    onClick={() => setStatusFilter(pill.key)}
                  >
                    <span>{pill.label}</span>
                    <span className="count-chip">{pill.count}</span>
                  </button>
                ))}
              </div>

              <div className="platform-search-wrap" style={{ minWidth: 240, maxWidth: 320 }}>
                <Search size={15} className="platform-search-icon" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search business, ID, admin"
                  placeholder="Search business, ID, admin..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="platform-table-wrap">
              <table className="platform-table">
                <thead>
                  <tr>
                    <th scope="col">Business</th>
                    <th scope="col">Business Admin</th>
                    <th scope="col">Industry / Type</th>
                    <th scope="col">Created</th>
                    <th scope="col">Status</th>
                    <th scope="col" aria-label="Open" />
                  </tr>
                </thead>
                <tbody>
                  {filteredBusinesses.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--pl-muted)' }}>
                        No businesses match the current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredBusinesses.slice(0, 8).map((biz) => (
                      <tr
                        key={biz.id}
                        style={{ cursor: 'pointer' }}
                        onClick={() => navigate(`/super-admin/businesses?q=${encodeURIComponent(biz.name)}`)}
                      >
                        <td className="platform-cell-block" data-label="Business">
                          <div className="platform-row-entity">
                            <span className="platform-row-avatar" aria-hidden="true">{initials(biz.name)}</span>
                            <span className="platform-cell-primary" style={{ minWidth: 0 }}>
                              <span style={{ fontWeight: 700, color: 'var(--pl-ink)' }}>{biz.name}</span>
                              <span className="platform-cell-muted" style={{ fontFamily: 'monospace' }}>
                                {biz.id.slice(0, 8)}…
                              </span>
                            </span>
                          </div>
                        </td>
                        <td data-label="Business Admin" style={{ maxWidth: 240 }}>
                          {biz.businessAdmin ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, maxWidth: '100%' }}>
                              <Mail size={13} color="var(--pl-muted)" style={{ flexShrink: 0 }} aria-hidden="true" />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={biz.businessAdmin.email}>
                                {biz.businessAdmin.email}
                              </span>
                            </span>
                          ) : (
                            <span className="platform-cell-muted">Unassigned</span>
                          )}
                        </td>
                        <td data-label="Industry / Type" style={{ whiteSpace: 'nowrap' }}>
                          <span className="platform-industry-pill">{displayIndustry(biz.industry)}</span>
                          <span className="platform-cell-muted" style={{ display: 'inline', marginLeft: 6, textTransform: 'capitalize' }}>
                            {biz.businessType}
                          </span>
                        </td>
                        <td data-label="Created" style={{ whiteSpace: 'nowrap' }}>{formatDate(biz.createdAt)}</td>
                        <td data-label="Status" style={{ whiteSpace: 'nowrap' }}><StatusBadge status={biz.status} /></td>
                        <td style={{ textAlign: 'right', width: 32 }}>
                          <ChevronRight size={15} color="var(--pl-muted)" aria-hidden="true" />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div style={{ padding: '10px 18px', borderTop: '1px solid var(--pl-border)', fontSize: 12, color: 'var(--pl-muted)' }}>
              Showing {Math.min(8, filteredBusinesses.length)} of {filteredBusinesses.length} businesses
            </div>
          </section>
        </>
      )}
    </>
  )
}

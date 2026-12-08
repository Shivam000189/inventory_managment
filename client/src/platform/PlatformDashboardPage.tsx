import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Building2, RefreshCw, Store, Users } from 'lucide-react'
import { platformApi, type PlatformOverview } from './platformApi'
import { InlineError, PageHeading } from './components'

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

function pct(part: number, total: number): string {
  if (total <= 0 || part <= 0) return '0%'
  return `${Math.max(4, Math.round((part / total) * 100))}%`
}

export function PlatformDashboardPage() {
  const [overview, setOverview] = useState<PlatformOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadOverview = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setOverview(assertOverview(await platformApi.overview()))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load platform metrics.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadOverview()
  }, [loadOverview])

  useEffect(() => {
    window.addEventListener('stockroom:data-changed', loadOverview)
    return () => window.removeEventListener('stockroom:data-changed', loadOverview)
  }, [loadOverview])

  const cards = overview
    ? [
        {
          title: 'Businesses',
          value: overview.businesses.total,
          activeCount: overview.businesses.active,
          warnCount: overview.businesses.suspended,
          mutedCount: overview.businesses.deactivated,
          chip: `${overview.businesses.createdThisMonth.toLocaleString()} this month`,
          icon: <Building2 size={18} aria-hidden="true" />,
          detail: `${overview.businesses.active} active · ${overview.businesses.suspended} suspended · ${overview.businesses.deactivated} deactivated`,
        },
        {
          title: 'Business Admins',
          value: overview.businessAdmins.total,
          activeCount: overview.businessAdmins.active,
          warnCount: 0,
          mutedCount: overview.businessAdmins.inactive,
          chip: overview.businessAdmins.total > 0
            ? `${Math.round((overview.businessAdmins.active / overview.businessAdmins.total) * 100)}% active`
            : '0 active',
          icon: <Users size={18} aria-hidden="true" />,
          detail: `${overview.businessAdmins.active} active · ${overview.businessAdmins.inactive} inactive`,
        },
        {
          title: 'Salespeople',
          value: overview.salespeople.total,
          activeCount: overview.salespeople.active,
          warnCount: overview.salespeople.pending,
          mutedCount: overview.salespeople.inactive,
          chip: `${overview.salespeople.active.toLocaleString()} active`,
          icon: <Store size={18} aria-hidden="true" />,
          detail: `${overview.salespeople.active} active · ${overview.salespeople.pending} pending · ${overview.salespeople.inactive} inactive`,
        },
      ]
    : []

  return (
    <>
      <PageHeading
        eyebrow={<>Platform <span>/</span> <strong>Dashboard</strong></>}
        title="Platform dashboard"
        description="Real-time health, provisioning, and account activity across all StockRoom workspaces."
        action={
          <>
            <button
              className="platform-button"
              type="button"
              onClick={() => void loadOverview()}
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

      <section className="platform-card-grid" aria-label="Platform metrics" aria-busy={loading}>
        {loading && !overview
          ? ['Businesses', 'Business Admins', 'Salespeople'].map((title) => (
              <div className="platform-card" key={title} role="status">
                <div className="platform-card-top">
                  <span className="platform-card-label">{title}</span>
                  <span className="platform-card-icon" aria-hidden="true">
                    <Building2 size={18} />
                  </span>
                </div>
                <span className="platform-card-value">—</span>
                <div className="platform-progress-track" />
                <span className="platform-card-detail">Loading metrics…</span>
              </div>
            ))
          : cards.map((card) => (
              <article className="platform-card" key={card.title}>
                <div className="platform-card-top">
                  <span className="platform-card-label">{card.title}</span>
                  <span className="platform-card-icon">{card.icon}</span>
                </div>
                <div className="platform-card-value-row">
                  <strong className="platform-card-value">{card.value.toLocaleString()}</strong>
                  <span className="platform-card-chip">{card.chip}</span>
                </div>
                <div className="platform-progress-track" aria-hidden="true">
                  {card.activeCount > 0 && (
                    <span
                      className="platform-progress-bar-active"
                      style={{ width: pct(card.activeCount, card.value) }}
                    />
                  )}
                  {card.warnCount > 0 && (
                    <span
                      className="platform-progress-bar-warn"
                      style={{ width: pct(card.warnCount, card.value) }}
                    />
                  )}
                  {card.mutedCount > 0 && (
                    <span
                      className="platform-progress-bar-muted"
                      style={{ width: pct(card.mutedCount, card.value) }}
                    />
                  )}
                </div>
                <span className="platform-card-detail">{card.detail}</span>
              </article>
            ))}
      </section>

      <section className="platform-quick-actions" aria-label="Quick actions">
        <Link className="platform-action-card" to="/super-admin/businesses">
          <div className="platform-action-card-left">
            <span className="platform-card-icon"><Building2 size={18} aria-hidden="true" /></span>
            <div className="platform-action-card-text">
              <strong>Businesses Directory</strong>
              <span>Provision workspaces &amp; manage status</span>
            </div>
          </div>
          <ArrowRight size={16} color="#6b7686" aria-hidden="true" />
        </Link>

        <Link className="platform-action-card" to="/super-admin/business-admins">
          <div className="platform-action-card-left">
            <span className="platform-card-icon"><Users size={18} aria-hidden="true" /></span>
            <div className="platform-action-card-text">
              <strong>Business Admins</strong>
              <span>Review admin accounts &amp; assignments</span>
            </div>
          </div>
          <ArrowRight size={16} color="#6b7686" aria-hidden="true" />
        </Link>
      </section>

      {!loading && overview && overview.businesses.total === 0 &&
        overview.businessAdmins.total === 0 && overview.salespeople.total === 0 && (
          <section className="platform-panel platform-state" aria-label="Empty platform">
            No businesses or user accounts have been provisioned yet.
          </section>
        )}
    </>
  )
}

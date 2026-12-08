import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, Building2, CheckCircle2, PauseCircle, Plus, RefreshCw, Search } from 'lucide-react'
import { platformApi, type BusinessStatus, type PlatformBusiness, type PlatformOverview, type PlatformPage } from './platformApi'
import { PageHeading, Pagination, PlatformConfirmDialog, PlatformSelect, StatusBadge, TableState } from './components'
import { assertPlatformPage, displayIndustry, formatDate } from './platformUtils'
import { CreateBusinessDialog } from './CreateBusinessDialog'
import { OneTimeCredentialDialog } from './OneTimeCredentialDialog'
import type { CreatedBusinessCredentials } from './platformApi'

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'B'
}

const INDUSTRIES = [
  'grocery', 'pharmacy', 'electronics', 'clothing', 'hardware',
  'automotive', 'other',
]
const STATUSES: BusinessStatus[] = ['active', 'suspended', 'deactivated']
const PAGE_SIZE = 20

export function PlatformBusinessesPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialQuery = searchParams.get('q') || ''
  const [businesses, setBusinesses] = useState<PlatformPage<PlatformBusiness> | null>(null)
  const [overview, setOverview] = useState<PlatformOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [search, setSearch] = useState(initialQuery)
  const [query, setQuery] = useState(initialQuery)
  const [status, setStatus] = useState('')
  const [industry, setIndustry] = useState('')
  const [page, setPage] = useState(1)
  const [pendingStatus, setPendingStatus] = useState<Record<string, BusinessStatus>>({})
  const [savingId, setSavingId] = useState('')
  const [confirmAction, setConfirmAction] = useState<{ business: PlatformBusiness; nextStatus: BusinessStatus } | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [credentials, setCredentials] = useState<CreatedBusinessCredentials | null>(null)

  useEffect(() => {
    const paramQuery = searchParams.get('q') || ''
    setSearch(paramQuery)
    setQuery(paramQuery.trim())
    setPage(1)
  }, [searchParams])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const loadBusinesses = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [result, overviewResult] = await Promise.all([
        platformApi.businesses({
          page,
          limit: PAGE_SIZE,
          q: query,
          status,
          industry,
        }),
        platformApi.overview().catch(() => null),
      ])
      setBusinesses(assertPlatformPage(result))
      if (overviewResult) setOverview(overviewResult)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load businesses.')
    } finally {
      setLoading(false)
    }
  }, [page, query, status, industry])

  useEffect(() => {
    void loadBusinesses()
  }, [loadBusinesses])

  useEffect(() => {
    window.addEventListener('stockroom:data-changed', loadBusinesses)
    return () => window.removeEventListener('stockroom:data-changed', loadBusinesses)
  }, [loadBusinesses])

  const commitStatusUpdate = async (business: PlatformBusiness, nextStatus: BusinessStatus) => {
    setSavingId(business.id)
    setActionError('')
    try {
      await platformApi.setBusinessStatus(business.id, nextStatus)
      setPendingStatus((current) => {
        const updated = { ...current }
        delete updated[business.id]
        return updated
      })
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Unable to update business status.')
    } finally {
      setSavingId('')
      setConfirmAction(null)
    }
  }

  const updateStatus = (business: PlatformBusiness) => {
    const nextStatus = pendingStatus[business.id] || business.status
    if (nextStatus === business.status) return
    if (nextStatus !== 'active') {
      setConfirmAction({ business, nextStatus })
      return
    }
    void commitStatusUpdate(business, nextStatus)
  }

  const applyFilter = (setFilter: (value: string) => void, value: string) => {
    setFilter(value)
    setPage(1)
  }

  const hasActiveFilters = Boolean(search || status || industry)

  const clearFilters = () => {
    setSearch('')
    setQuery('')
    setStatus('')
    setIndustry('')
    setPage(1)
    if (searchParams.has('q')) {
      setSearchParams({}, { replace: true })
    }
  }

  return (
    <>
      <PageHeading
        eyebrow={<>Platform <span>/</span> <strong>Businesses</strong></>}
        title="Businesses"
        description="Manage every business workspace running on StockRoom."
        action={
          <>
            <button className="platform-button" type="button" onClick={() => void loadBusinesses()} disabled={loading}>
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button className="platform-button platform-button-primary" type="button" onClick={() => setShowCreate(true)}>
              <Plus size={16} aria-hidden="true" /> Create business
            </button>
          </>
        }
      />

      <section className="platform-kpi-strip" aria-label="Business summary">
        <button
          type="button"
          className={`platform-kpi-card${status === '' ? ' is-selected' : ''}`}
          onClick={() => applyFilter(setStatus, '')}
        >
          <div className="platform-kpi-copy">
            <span className="platform-kpi-label">Total Businesses</span>
            <strong className="platform-kpi-value">
              {overview ? overview.businesses.total.toLocaleString() : (businesses?.meta.total.toLocaleString() ?? '—')}
            </strong>
          </div>
          <span className="platform-kpi-icon platform-kpi-icon-blue" aria-hidden="true">
            <Building2 size={18} />
          </span>
        </button>

        <button
          type="button"
          className={`platform-kpi-card${status === 'active' ? ' is-selected' : ''}`}
          onClick={() => applyFilter(setStatus, status === 'active' ? '' : 'active')}
        >
          <div className="platform-kpi-copy">
            <span className="platform-kpi-label">Active</span>
            <strong className="platform-kpi-value">
              {overview ? overview.businesses.active.toLocaleString() : '—'}
            </strong>
          </div>
          <span className="platform-kpi-icon platform-kpi-icon-green" aria-hidden="true">
            <CheckCircle2 size={18} />
          </span>
        </button>

        <button
          type="button"
          className={`platform-kpi-card${status === 'suspended' ? ' is-selected' : ''}`}
          onClick={() => applyFilter(setStatus, status === 'suspended' ? '' : 'suspended')}
        >
          <div className="platform-kpi-copy">
            <span className="platform-kpi-label">Suspended</span>
            <strong className="platform-kpi-value">
              {overview ? overview.businesses.suspended.toLocaleString() : '—'}
            </strong>
          </div>
          <span className="platform-kpi-icon platform-kpi-icon-amber" aria-hidden="true">
            <PauseCircle size={18} />
          </span>
        </button>

        <button
          type="button"
          className={`platform-kpi-card${status === 'deactivated' ? ' is-selected' : ''}`}
          onClick={() => applyFilter(setStatus, status === 'deactivated' ? '' : 'deactivated')}
        >
          <div className="platform-kpi-copy">
            <span className="platform-kpi-label">Deactivated</span>
            <strong className="platform-kpi-value">
              {overview ? overview.businesses.deactivated.toLocaleString() : '—'}
            </strong>
          </div>
          <span className="platform-kpi-icon platform-kpi-icon-rose" aria-hidden="true">
            <AlertTriangle size={18} />
          </span>
        </button>
      </section>
      <section className="platform-panel" aria-label="Business list">
        <div className="platform-toolbar">
          <div className="platform-search-wrap">
            <Search size={16} className="platform-search-icon" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search businesses"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search business, email, or admin…"
              maxLength={120}
            />
          </div>
          <PlatformSelect
            ariaLabel="Filter by status"
            value={status}
            onChange={(value) => applyFilter(setStatus, value)}
            options={[
              { value: '', label: 'All statuses' },
              ...STATUSES.map((value) => ({ value, label: displayIndustry(value) })),
            ]}
          />
          <PlatformSelect
            ariaLabel="Filter by industry"
            value={industry}
            onChange={(value) => applyFilter(setIndustry, value)}
            options={[
              { value: '', label: 'All industries' },
              ...INDUSTRIES.map((value) => ({ value, label: displayIndustry(value) })),
            ]}
          />
          {hasActiveFilters && (
            <button className="platform-button" type="button" onClick={clearFilters}>
              Clear
            </button>
          )}
        </div>
        {actionError && <div style={{ padding: '12px 20px 0' }}><p className="platform-table-error" role="alert">{actionError}</p></div>}
        <div className="platform-table-wrap">
          <table className="platform-table">
            <thead>
              <tr>
                <th scope="col">Business</th>
                <th scope="col">Industry</th>
                <th scope="col">Business Admin</th>
                <th scope="col">Status</th>
                <th scope="col">Created</th>
                <th scope="col">Manage status</th>
              </tr>
            </thead>
            <tbody>
              {businesses?.items.map((business) => {
                const isDirty = (pendingStatus[business.id] || business.status) !== business.status
                return (
                  <tr key={business.id}>
                    <td className="platform-cell-block" data-label="Business">
                      <div className="platform-row-entity">
                        <span className="platform-row-avatar" aria-hidden="true">{initials(business.name)}</span>
                        <span className="platform-cell-primary">
                          {business.name}
                          <span className="platform-cell-muted">{business.email || business.phone || 'No contact details'}</span>
                          <span className="platform-cell-muted">
                            {[business.city, business.state, business.country].filter(Boolean).join(', ') || 'Location not provided'}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td data-label="Industry">{displayIndustry(business.industry)}</td>
                    <td className="platform-cell-block" data-label="Business Admin">
                      {business.businessAdmin ? (
                        <span className="platform-cell-primary">
                          {business.businessAdmin.name}
                          <span className="platform-cell-muted">{business.businessAdmin.email}</span>
                        </span>
                      ) : <span className="platform-cell-muted">No Business Admin</span>}
                    </td>
                    <td data-label="Status"><StatusBadge status={business.status} /></td>
                    <td data-label="Created">{formatDate(business.createdAt)}</td>
                    <td className="platform-cell-block" data-label="Manage status">
                      <div className="platform-inline-actions">
                        <PlatformSelect
                          variant="pill"
                          align="right"
                          ariaLabel={`Set ${business.name} status`}
                          value={pendingStatus[business.id] || business.status}
                          onChange={(value) => setPendingStatus((current) => ({
                            ...current,
                            [business.id]: value as BusinessStatus,
                          }))}
                          options={STATUSES.map((value) => ({ value, label: displayIndustry(value) }))}
                        />
                        <button
                          className={`platform-button${isDirty ? ' platform-button-dark' : ''}`}
                          type="button"
                          disabled={savingId === business.id || !isDirty}
                          onClick={() => void updateStatus(business)}
                        >
                          {savingId === business.id ? 'Saving…' : 'Apply'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
              <TableState
                loading={loading}
                error={error}
                empty={!loading && !error && businesses?.items.length === 0}
                columns={6}
                emptyTitle={hasActiveFilters ? 'No businesses match your current filters.' : 'No businesses have been provisioned yet.'}
                emptyAction={
                  hasActiveFilters ? (
                    <button type="button" className="platform-button" onClick={clearFilters}>
                      Clear filters
                    </button>
                  ) : (
                    <button type="button" className="platform-button platform-button-primary" onClick={() => setShowCreate(true)}>
                      <Plus size={15} aria-hidden="true" /> Create business
                    </button>
                  )
                }
              />
            </tbody>
          </table>
        </div>
        {businesses && (
          <Pagination meta={businesses.meta} loading={loading} onPageChange={setPage} />
        )}
        {!businesses && !loading && error && (
          <div className="platform-pagination">
            <button className="platform-button" type="button" onClick={() => void loadBusinesses()}>
              <RefreshCw size={15} aria-hidden="true" /> Retry
            </button>
          </div>
        )}
      </section>

      {showCreate && (
        <CreateBusinessDialog
          onClose={() => setShowCreate(false)}
          onCreated={(created) => {
            setShowCreate(false)
            setCredentials(created)
          }}
        />
      )}
      {credentials && (
        <OneTimeCredentialDialog credentials={credentials} onClose={() => setCredentials(null)} />
      )}
      <PlatformConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.nextStatus === 'deactivated' ? `Deactivate ${confirmAction.business.name}?` : `Suspend ${confirmAction?.business.name ?? ''}?`}
        message={
          confirmAction?.nextStatus === 'deactivated'
            ? `Users of ${confirmAction.business.name} will be signed out immediately and cannot access this business until reactivated. Business data will be retained.`
            : `Users of ${confirmAction?.business.name ?? ''} will be signed out immediately and cannot access this business until reactivated.`
        }
        confirmLabel={confirmAction?.nextStatus === 'deactivated' ? 'Deactivate business' : 'Suspend business'}
        loading={Boolean(confirmAction && savingId === confirmAction.business.id)}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction) void commitStatusUpdate(confirmAction.business, confirmAction.nextStatus)
        }}
      />
    </>
  )
}

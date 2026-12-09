import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, CheckCircle2, RefreshCw, Search, UserX, Users } from 'lucide-react'
import {
  platformApi,
  type BusinessAdminStatus,
  type PlatformBusinessAdmin,
  type PlatformOverview,
  type PlatformPage,
} from './platformApi'
import { PageHeading, Pagination, PlatformConfirmDialog, PlatformSelect, StatusBadge, TableState } from './components'
import { assertPlatformPage, displayIndustry, formatDate } from './platformUtils'

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'A'
}

const INDUSTRIES = [
  'grocery', 'pharmacy', 'electronics', 'clothing', 'hardware',
  'automotive', 'other',
]
const PAGE_SIZE = 20

export function PlatformBusinessAdminsPage() {
  const [admins, setAdmins] = useState<PlatformPage<PlatformBusinessAdmin> | null>(null)
  const [overview, setOverview] = useState<PlatformOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [industry, setIndustry] = useState('')
  const [page, setPage] = useState(1)
  const [savingId, setSavingId] = useState('')
  const [confirmDeactivate, setConfirmDeactivate] = useState<PlatformBusinessAdmin | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const loadAdmins = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [result, overviewResult] = await Promise.all([
        platformApi.businessAdmins({
          page,
          limit: PAGE_SIZE,
          q: query,
          status,
          industry,
        }),
        platformApi.overview().catch(() => null),
      ])
      setAdmins(assertPlatformPage(result))
      if (overviewResult) setOverview(overviewResult)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load Business Admins.')
    } finally {
      setLoading(false)
    }
  }, [page, query, status, industry])

  useEffect(() => {
    void loadAdmins()
  }, [loadAdmins])

  useEffect(() => {
    window.addEventListener('stockroom:data-changed', loadAdmins)
    return () => window.removeEventListener('stockroom:data-changed', loadAdmins)
  }, [loadAdmins])

  const applyFilter = (setFilter: (value: string) => void, value: string) => {
    setFilter(value)
    setPage(1)
  }

  const commitStatusUpdate = async (admin: PlatformBusinessAdmin, nextStatus: BusinessAdminStatus) => {
    setSavingId(admin.id)
    setActionError('')
    try {
      await platformApi.setBusinessAdminStatus(admin.id, nextStatus)
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Unable to update Business Admin status.')
    } finally {
      setSavingId('')
      setConfirmDeactivate(null)
    }
  }

  const hasActiveFilters = Boolean(search || status || industry)

  const clearFilters = () => {
    setSearch('')
    setQuery('')
    setStatus('')
    setIndustry('')
    setPage(1)
  }

  return (
    <>
      <PageHeading
        eyebrow={<>Platform <span>/</span> <strong>Business Admins</strong></>}
        title="Business Admins"
        description="Review provisioned Business Admin accounts and manage workspace access."
        action={
          <button className="platform-button" type="button" onClick={() => void loadAdmins()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        }
      />

      <section className="platform-kpi-strip" aria-label="Business Admin summary">
        <button
          type="button"
          className={`platform-kpi-card${status === '' ? ' is-selected' : ''}`}
          onClick={() => {
            setStatus('')
            setPage(1)
          }}
        >
          <div className="platform-kpi-copy">
            <span className="platform-kpi-label">Total Admins</span>
            <strong className="platform-kpi-value">
              {overview ? overview.businessAdmins.total.toLocaleString() : (admins?.meta.total.toLocaleString() ?? '—')}
            </strong>
          </div>
          <span className="platform-kpi-icon platform-kpi-icon-blue" aria-hidden="true">
            <Users size={18} />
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
              {overview ? overview.businessAdmins.active.toLocaleString() : '—'}
            </strong>
          </div>
          <span className="platform-kpi-icon platform-kpi-icon-green" aria-hidden="true">
            <CheckCircle2 size={18} />
          </span>
        </button>

        <button
          type="button"
          className={`platform-kpi-card${status === 'inactive' ? ' is-selected' : ''}`}
          onClick={() => applyFilter(setStatus, status === 'inactive' ? '' : 'inactive')}
        >
          <div className="platform-kpi-copy">
            <span className="platform-kpi-label">Inactive</span>
            <strong className="platform-kpi-value">
              {overview ? overview.businessAdmins.inactive.toLocaleString() : '—'}
            </strong>
          </div>
          <span className="platform-kpi-icon platform-kpi-icon-rose" aria-hidden="true">
            <UserX size={18} />
          </span>
        </button>

        <div className="platform-kpi-card is-static">
          <div className="platform-kpi-copy">
            <span className="platform-kpi-label">Total Businesses</span>
            <strong className="platform-kpi-value">
              {overview ? overview.businesses.total.toLocaleString() : '—'}
            </strong>
          </div>
          <span className="platform-kpi-icon platform-kpi-icon-amber" aria-hidden="true">
            <Building2 size={18} />
          </span>
        </div>
      </section>
      <section className="platform-panel" aria-label="Business Admin list">
        <div className="platform-toolbar">
          <div className="platform-search-wrap">
            <Search size={16} className="platform-search-icon" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search Business Admins"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by admin name or email…"
              maxLength={120}
            />
          </div>
          <PlatformSelect
            ariaLabel="Filter by status"
            value={status}
            onChange={(value) => applyFilter(setStatus, value)}
            options={[
              { value: '', label: 'All statuses' },
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ]}
          />
          <PlatformSelect
            ariaLabel="Filter by business industry"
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
                <th scope="col">Business Admin</th>
                <th scope="col">Business</th>
                <th scope="col">Industry</th>
                <th scope="col">Status</th>
                <th scope="col">Created</th>
                <th scope="col" className="platform-col-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {admins?.items.map((admin) => {
                const isSaving = savingId === admin.id
                const isActive = admin.status === 'active'
                return (
                  <tr key={admin.id}>
                    <td className="platform-cell-block" data-label="Business Admin">
                      <div className="platform-row-entity">
                        <span className="platform-row-avatar" aria-hidden="true">{initials(admin.name)}</span>
                        <span className="platform-cell-primary" style={{ minWidth: 0 }}>
                          {admin.name}
                          <span className="platform-cell-muted platform-email-text" title={admin.email}>{admin.email}</span>
                        </span>
                      </div>
                    </td>
                    <td data-label="Business">
                      {admin.business?.name ? (
                        <span className="platform-cell-truncate" title={admin.business.name}>
                          {admin.business.name}
                        </span>
                      ) : (
                        <span className="platform-cell-muted">No business assigned</span>
                      )}
                    </td>
                    <td className="platform-cell-nowrap" data-label="Industry">
                      {admin.business ? displayIndustry(admin.business.industry) : '—'}
                    </td>
                    <td className="platform-cell-nowrap" data-label="Status"><StatusBadge status={admin.status} /></td>
                    <td className="platform-cell-nowrap" data-label="Created">{formatDate(admin.createdAt)}</td>
                    <td className="platform-cell-block platform-col-actions" data-label="Actions">
                      <div className="platform-inline-actions">
                        <button
                          className={`platform-button ${isActive ? 'platform-button-danger-ghost' : 'platform-button-success-ghost'}`}
                          type="button"
                          disabled={isSaving}
                          aria-label={`${isActive ? 'Deactivate' : 'Activate'} ${admin.name}`}
                          onClick={() => {
                            if (isActive) {
                              setConfirmDeactivate(admin)
                            } else {
                              void commitStatusUpdate(admin, 'active')
                            }
                          }}
                        >
                          {isSaving ? (isActive ? 'Deactivating…' : 'Activating…') : (isActive ? 'Deactivate' : 'Activate')}
                        </button>
                        {admin.business && (
                          <Link
                            to={`/super-admin/businesses?q=${encodeURIComponent(admin.business.name)}`}
                            className="platform-button"
                            aria-label={`Manage ${admin.business.name}`}
                            style={{ textDecoration: 'none' }}
                          >
                            Manage
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
              <TableState
                loading={loading}
                error={error}
                empty={!loading && !error && admins?.items.length === 0}
                columns={6}
                emptyTitle={hasActiveFilters ? 'No Business Admins match your current filters.' : 'No Business Admins have been provisioned yet.'}
                emptyAction={
                  hasActiveFilters ? (
                    <button type="button" className="platform-button" onClick={clearFilters}>
                      Clear filters
                    </button>
                  ) : undefined
                }
              />
            </tbody>
          </table>
        </div>
        {admins && <Pagination meta={admins.meta} loading={loading} onPageChange={setPage} />}
        {!admins && !loading && error && (
          <div className="platform-pagination">
            <button className="platform-button" type="button" onClick={() => void loadAdmins()}>
              <RefreshCw size={15} aria-hidden="true" /> Retry
            </button>
          </div>
        )}
      </section>

      <PlatformConfirmDialog
        open={Boolean(confirmDeactivate)}
        title={`Deactivate ${confirmDeactivate?.name ?? 'Business Admin'}?`}
        message={`${confirmDeactivate?.name ?? 'This admin'} will be signed out immediately and will not be able to access their business until reactivated.`}
        confirmLabel="Deactivate admin"
        loading={Boolean(confirmDeactivate && savingId === confirmDeactivate.id)}
        onCancel={() => setConfirmDeactivate(null)}
        onConfirm={() => {
          if (confirmDeactivate) void commitStatusUpdate(confirmDeactivate, 'inactive')
        }}
      />
    </>
  )
}

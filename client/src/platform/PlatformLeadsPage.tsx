import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Mail, MessageSquare, PhoneCall, RefreshCw, Search, Trash2, UserPlus } from 'lucide-react'
import { platformApi, type DemoLead, type LeadStatus, type PlatformPage } from './platformApi'
import {
  InlineError,
  PageHeading,
  Pagination,
  PlatformConfirmDialog,
  PlatformDialog,
  PlatformSelect,
  StatusBadge,
  TableState,
} from './components'
import { assertPlatformPage, formatDate } from './platformUtils'

const LEAD_STATUSES: LeadStatus[] = ['new', 'contacted', 'qualified', 'converted', 'archived']
const PAGE_SIZE = 20

const SOURCE_LABELS: Record<string, string> = {
  cta_banner: 'Landing CTA Banner',
  hero: 'Hero CTA',
  pricing: 'Pricing Section',
}

export function PlatformLeadsPage() {
  const [leads, setLeads] = useState<PlatformPage<DemoLead> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [savingId, setSavingId] = useState('')
  const [editingLead, setEditingLead] = useState<DemoLead | null>(null)
  const [notesDraft, setNotesDraft] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<DemoLead | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const loadLeads = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await platformApi.leads({
        page,
        limit: PAGE_SIZE,
        q: query,
        status: statusFilter,
      })
      setLeads(assertPlatformPage(result))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load demo leads.')
    } finally {
      setLoading(false)
    }
  }, [page, query, statusFilter])

  useEffect(() => {
    void loadLeads()
  }, [loadLeads])

  const handleStatusChange = async (lead: DemoLead, nextStatus: LeadStatus) => {
    if (lead.status === nextStatus) return
    setSavingId(lead.id)
    setActionError('')
    try {
      await platformApi.updateLead(lead.id, { status: nextStatus })
      await loadLeads()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Unable to update lead status.')
    } finally {
      setSavingId('')
    }
  }

  const handleSaveNotes = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingLead) return
    setSavingId(editingLead.id)
    setActionError('')
    try {
      await platformApi.updateLead(editingLead.id, { notes: notesDraft.trim() || null })
      setEditingLead(null)
      await loadLeads()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Unable to save lead notes.')
    } finally {
      setSavingId('')
    }
  }

  const handleDeleteLead = async () => {
    if (!confirmDelete) return
    setSavingId(confirmDelete.id)
    setActionError('')
    try {
      await platformApi.deleteLead(confirmDelete.id)
      setConfirmDelete(null)
      await loadLeads()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Unable to delete lead.')
    } finally {
      setSavingId('')
    }
  }

  const rows = leads?.items || []
  const totalCount = leads?.meta?.total ?? rows.length
  const newCount = rows.filter((r) => r.status === 'new').length
  const convertedCount = rows.filter((r) => r.status === 'converted').length

  return (
    <>
      <PageHeading
        eyebrow={<>Platform <span>/</span> <strong>Leads</strong></>}
        title="Demo Leads"
        description="Email leads captured from the landing page Demo Request form."
        action={
          <button
            type="button"
            className="platform-button"
            onClick={() => void loadLeads()}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        }
      />

      {/* Summary Strip */}
      <section className="platform-kpi-strip" style={{ marginTop: 18 }} aria-label="Leads summary">
        <button
          type="button"
          aria-pressed={statusFilter === ''}
          className={`platform-kpi-card${statusFilter === '' ? ' is-selected' : ''}`}
          onClick={() => {
            setStatusFilter('')
            setPage(1)
          }}
        >
          <div className="platform-kpi-copy">
            <span className="platform-kpi-label">Total Leads</span>
            <strong className="platform-kpi-value">{totalCount}</strong>
          </div>
          <span className="platform-kpi-icon platform-kpi-icon-blue" aria-hidden="true">
            <Mail size={18} />
          </span>
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === 'new'}
          className={`platform-kpi-card${statusFilter === 'new' ? ' is-selected' : ''}`}
          onClick={() => {
            setStatusFilter(statusFilter === 'new' ? '' : 'new')
            setPage(1)
          }}
        >
          <div className="platform-kpi-copy">
            <span className="platform-kpi-label">New (Page)</span>
            <strong className="platform-kpi-value">{newCount}</strong>
          </div>
          <span className="platform-kpi-icon platform-kpi-icon-amber" aria-hidden="true">
            <UserPlus size={18} />
          </span>
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === 'contacted'}
          className={`platform-kpi-card${statusFilter === 'contacted' ? ' is-selected' : ''}`}
          onClick={() => {
            setStatusFilter(statusFilter === 'contacted' ? '' : 'contacted')
            setPage(1)
          }}
        >
          <div className="platform-kpi-copy">
            <span className="platform-kpi-label">Contacted (Page)</span>
            <strong className="platform-kpi-value">{rows.filter((r) => r.status === 'contacted').length}</strong>
          </div>
          <span className="platform-kpi-icon platform-kpi-icon-indigo" aria-hidden="true">
            <PhoneCall size={18} />
          </span>
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === 'converted'}
          className={`platform-kpi-card${statusFilter === 'converted' ? ' is-selected' : ''}`}
          onClick={() => {
            setStatusFilter(statusFilter === 'converted' ? '' : 'converted')
            setPage(1)
          }}
        >
          <div className="platform-kpi-copy">
            <span className="platform-kpi-label">Converted (Page)</span>
            <strong className="platform-kpi-value">{convertedCount}</strong>
          </div>
          <span className="platform-kpi-icon platform-kpi-icon-green" aria-hidden="true">
            <CheckCircle2 size={18} />
          </span>
        </button>
      </section>

      {actionError && (
        <div style={{ marginBottom: 16 }}>
          <InlineError message={actionError} />
        </div>
      )}

      {/* Filter Toolbar & Table */}
      <section className="platform-panel" aria-label="Demo leads list">
        <div className="platform-toolbar">
          <div className="platform-search-wrap">
            <Search size={16} className="platform-search-icon" aria-hidden="true" />
            <input
              type="search"
              placeholder="Search by email, source, or notes…"
              aria-label="Search demo leads"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <PlatformSelect
            ariaLabel="Filter by lead status"
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val)
              setPage(1)
            }}
            options={[
              { value: '', label: 'All statuses' },
              ...LEAD_STATUSES.map((s) => ({
                value: s,
                label: s.charAt(0).toUpperCase() + s.slice(1),
              })),
            ]}
          />
        </div>

        {/* Leads Table */}
        <div className="platform-table-wrap">
          <table className="platform-table">
            <thead>
              <tr>
                <th>Lead Email</th>
                <th>Source</th>
                <th>Status</th>
                <th>Notes</th>
                <th>Submitted</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              <TableState
                loading={loading}
                error={error}
                empty={!loading && !error && rows.length === 0}
                columns={6}
                emptyTitle="No demo leads yet. Leads submitted from the landing page Demo Request form will appear here."
              />
              {!loading &&
                !error &&
                rows.map((lead) => (
                  <tr key={lead.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 999,
                            background: 'rgba(37, 99, 235, 0.1)',
                            color: '#2563eb',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <Mail size={15} aria-hidden="true" />
                        </span>
                        <a
                          href={`mailto:${lead.email}`}
                          style={{ fontWeight: 600, color: 'inherit', textDecoration: 'none' }}
                        >
                          {lead.email}
                        </a>
                      </div>
                    </td>
                    <td>{SOURCE_LABELS[lead.source] || lead.source}</td>
                    <td>
                      <StatusBadge status={lead.status} />
                    </td>
                    <td style={{ maxWidth: 240 }}>
                      <span
                        style={{
                          display: 'block',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          color: lead.notes ? 'inherit' : '#94a3b8',
                        }}
                        title={lead.notes || ''}
                      >
                        {lead.notes || 'No notes'}
                      </span>
                    </td>
                    <td>{formatDate(lead.createdAt)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <PlatformSelect
                          variant="pill"
                          align="right"
                          ariaLabel={`Change status for ${lead.email}`}
                          value={lead.status}
                          disabled={savingId === lead.id}
                          onChange={(next) => void handleStatusChange(lead, next as LeadStatus)}
                          options={LEAD_STATUSES.map((s) => ({
                            value: s,
                            label: s.charAt(0).toUpperCase() + s.slice(1),
                          }))}
                        />
                        <button
                          type="button"
                          className="platform-button"
                          title="Edit notes"
                          aria-label={`Edit notes for ${lead.email}`}
                          onClick={() => {
                            setEditingLead(lead)
                            setNotesDraft(lead.notes || '')
                          }}
                        >
                          <MessageSquare size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="platform-button"
                          title="Delete lead"
                          aria-label={`Delete ${lead.email}`}
                          disabled={savingId === lead.id}
                          onClick={() => setConfirmDelete(lead)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {leads?.meta && <Pagination meta={leads.meta} loading={loading} onPageChange={setPage} />}
      </section>

      {/* Notes Dialog */}
      {editingLead && (
        <PlatformDialog
          onClose={() => setEditingLead(null)}
          disabled={savingId === editingLead.id}
          ariaLabelledBy="lead-notes-title"
          width="min(460px, 100%)"
        >
          <form onSubmit={handleSaveNotes}>
            <div className="platform-dialog-header">
              <h2 id="lead-notes-title">Lead Notes</h2>
              <p className="platform-dialog-copy">{editingLead.email}</p>
            </div>
            <div className="platform-dialog-body">
              <label
                htmlFor="lead-notes-textarea"
                style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 8 }}
              >
                Follow-up Notes
              </label>
              <textarea
                id="lead-notes-textarea"
                rows={4}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: '1px solid #d1d5db',
                  fontSize: 13.5,
                  lineHeight: 1.5,
                  resize: 'vertical',
                }}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Add call notes, company name, or follow-up details…"
              />
            </div>
            <div className="platform-dialog-actions">
              <button
                type="button"
                className="platform-button"
                onClick={() => setEditingLead(null)}
                disabled={savingId === editingLead.id}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="platform-button platform-button-primary"
                disabled={savingId === editingLead.id}
              >
                {savingId === editingLead.id ? 'Saving…' : 'Save Notes'}
              </button>
            </div>
          </form>
        </PlatformDialog>
      )}

      {/* Delete Confirmation */}
      <PlatformConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete Demo Lead"
        message={confirmDelete ? `Are you sure you want to delete ${confirmDelete.email}? This action cannot be undone.` : ''}
        confirmLabel="Delete Lead"
        tone="danger"
        loading={Boolean(confirmDelete && savingId === confirmDelete.id)}
        onConfirm={() => void handleDeleteLead()}
        onCancel={() => setConfirmDelete(null)}
      />
    </>
  )
}

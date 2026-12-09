import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, AlertTriangle, Check, ChevronDown, ChevronLeft, ChevronRight, Eye, EyeOff } from 'lucide-react'
import type { PlatformMeta } from './platformApi'

export interface SelectOption {
  value: string
  label: string
}

export function PlatformSelect({
  value,
  onChange,
  options,
  placeholder = 'Select…',
  ariaLabel,
  variant = 'default',
  align = 'left',
  required = false,
  disabled = false,
}: {
  value: string
  onChange: (value: string) => void
  options: SelectOption[]
  placeholder?: string
  ariaLabel?: string
  variant?: 'default' | 'pill'
  align?: 'left' | 'right'
  required?: boolean
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [menuStyle, setMenuStyle] = useState<{ top: number; left: number; minWidth: number; maxHeight: number }>({
    top: 0,
    left: 0,
    minWidth: 160,
    maxHeight: 260,
  })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const listboxId = useId()

  const selected = options.find((opt) => opt.value === value)
  const displayLabel = selected ? selected.label : placeholder

  useEffect(() => {
    if (!open) return

    const updatePosition = () => {
      const el = triggerRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const minWidth = Math.max(rect.width, variant === 'pill' ? 148 : 170)
      const spaceBelow = window.innerHeight - rect.bottom - 12
      const spaceAbove = rect.top - 12
      const openUp = spaceBelow < 180 && spaceAbove > spaceBelow
      const maxHeight = Math.min(260, Math.max(120, openUp ? spaceAbove : spaceBelow))
      const top = openUp ? Math.max(12, rect.top - Math.min(260, options.length * 38 + 14) - 6) : rect.bottom + 6
      const rawLeft = align === 'right' ? rect.right - minWidth : rect.left
      const left = Math.max(12, Math.min(rawLeft, window.innerWidth - minWidth - 12))
      setMenuStyle({ top, left, minWidth, maxHeight })
    }

    updatePosition()

    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }

    window.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleKey)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleKey)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, align, variant, options.length])

  return (
    <div className={`platform-select-wrap${variant === 'pill' ? ' is-pill' : ''}`}>
      <button
        ref={triggerRef}
        type="button"
        className={`platform-select-trigger${variant === 'pill' ? ' is-pill' : ''}${open ? ' is-open' : ''}${!selected ? ' is-placeholder' : ''}`}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="platform-select-label">{displayLabel}</span>
        <ChevronDown size={15} className="platform-select-chevron" aria-hidden="true" />
      </button>
      {required && (
        <input
          className="platform-select-validator"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => {}}
        />
      )}

      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            className="platform-select-menu"
            style={{
              top: menuStyle.top,
              left: menuStyle.left,
              minWidth: menuStyle.minWidth,
              maxHeight: menuStyle.maxHeight,
            }}
          >
            {options.map((opt) => {
              const isSelected = opt.value === value
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`platform-select-option${isSelected ? ' is-selected' : ''}`}
                  onClick={() => {
                    onChange(opt.value)
                    setOpen(false)
                    triggerRef.current?.focus()
                  }}
                >
                  <span>{opt.label}</span>
                  {isSelected && <Check size={14} className="platform-select-check" aria-hidden="true" />}
                </button>
              )
            })}
          </div>,
          document.body,
        )}
    </div>
  )
}

export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="platform-title-row">
      <div className="platform-title-copy">
        {eyebrow && <span className="platform-title-eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && <div className="platform-title-actions">{action}</div>}
    </div>
  )
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={`platform-status platform-status-${status}`}>{status}</span>
}

export function InlineError({ message }: { message: string }) {
  return (
    <div className="platform-table-error" role="alert">
      <AlertCircle size={16} aria-hidden="true" /> {message}
    </div>
  )
}

export function TableState({
  loading,
  error,
  empty,
  columns,
  emptyTitle = 'No matching records found.',
  emptyAction,
}: {
  loading: boolean
  error: string
  empty: boolean
  columns: number
  emptyTitle?: string
  emptyAction?: ReactNode
}) {
  if (loading) {
    return (
      <>
        {[0, 1, 2].map((rowIdx) => (
          <tr key={`skeleton-${rowIdx}`} className="platform-skeleton-row" aria-busy="true">
            <td colSpan={columns} className="platform-skeleton-cell">
              <div className="platform-skeleton-stack">
                <span className="platform-skeleton-line" style={{ width: rowIdx % 2 === 0 ? '42%' : '54%' }} />
                <span className="platform-skeleton-line is-short" style={{ width: rowIdx % 2 === 0 ? '26%' : '34%' }} />
              </div>
            </td>
          </tr>
        ))}
      </>
    )
  }
  if (error) {
    return (
      <tr>
        <td colSpan={columns}><InlineError message={error} /></td>
      </tr>
    )
  }
  if (empty) {
    return (
      <tr>
        <td colSpan={columns} className="platform-state">
          <div className="platform-empty-box">
            <span>{emptyTitle}</span>
            {emptyAction}
          </div>
        </td>
      </tr>
    )
  }
  return null
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function PlatformDialog({
  onClose,
  disabled = false,
  ariaLabelledBy,
  width,
  children,
}: {
  onClose: () => void
  disabled?: boolean
  ariaLabelledBy: string
  width?: string
  children: ReactNode
}) {
  const dialogRef = useRef<HTMLElement>(null)
  const onCloseRef = useRef(onClose)
  const disabledRef = useRef(disabled)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    disabledRef.current = disabled
  }, [disabled])

  useEffect(() => {
    const previousFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const dialogEl = dialogRef.current
    if (dialogEl) {
      const focusables = Array.from(dialogEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.tabIndex !== -1 && el.offsetParent !== null,
      )
      const firstInput = focusables.find((el) => el.tagName === 'INPUT' || el.tagName === 'SELECT') || focusables[0]
      if (firstInput) {
        firstInput.focus()
      } else {
        dialogEl.focus()
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !disabledRef.current) {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusables = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.tabIndex !== -1 && el.offsetParent !== null,
      )
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      if (previousFocused && document.contains(previousFocused)) {
        previousFocused.focus()
      }
    }
  }, [])

  return (
    <div
      className="platform-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !disabled) onClose()
      }}
    >
      <section
        ref={dialogRef}
        className="platform-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={ariaLabelledBy}
        tabIndex={-1}
        style={width ? { width } : undefined}
      >
        {children}
      </section>
    </div>
  )
}

export function PlatformConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'danger' | 'primary'
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const titleId = useId()
  if (!open) return null

  return (
    <PlatformDialog onClose={onCancel} disabled={loading} ariaLabelledBy={titleId} width="min(440px, 100%)">
      <div className="platform-dialog-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span
            className={`platform-kpi-icon ${tone === 'danger' ? 'platform-kpi-icon-rose' : 'platform-kpi-icon-blue'}`}
            aria-hidden="true"
          >
            <AlertTriangle size={18} />
          </span>
          <h2 id={titleId}>{title}</h2>
        </div>
      </div>
      <div className="platform-dialog-body">
        <p className="platform-dialog-copy" style={{ marginTop: 0 }}>
          {message}
        </p>
      </div>
      <div className="platform-dialog-actions">
        <button className="platform-button" type="button" onClick={onCancel} disabled={loading}>
          {cancelLabel}
        </button>
        <button
          className={`platform-button ${tone === 'danger' ? 'platform-button-danger' : 'platform-button-primary'}`}
          type="button"
          onClick={onConfirm}
          disabled={loading}
        >
          {loading ? 'Processing…' : confirmLabel}
        </button>
      </div>
    </PlatformDialog>
  )
}

export function PlatformPasswordInput({
  className = '',
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="platform-password-wrap">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        className={`platform-password-input${className ? ` ${className}` : ''}`}
      />
      <button
        type="button"
        className="platform-password-toggle"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        onClick={() => setVisible((prev) => !prev)}
      >
        {visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
      </button>
    </div>
  )
}

export function Pagination({
  meta,
  loading,
  onPageChange,
}: {
  meta: PlatformMeta
  loading: boolean
  onPageChange: (page: number) => void
}) {
  const pages = Math.max(meta.pages, 1)
  const first = meta.total === 0 ? 0 : (meta.page - 1) * meta.limit + 1
  const last = Math.min(meta.page * meta.limit, meta.total)

  const pageNumbers: number[] = []
  const start = Math.max(1, meta.page - 1)
  const end = Math.min(pages, start + 2)
  for (let p = Math.max(1, end - 2); p <= end; p += 1) {
    pageNumbers.push(p)
  }

  return (
    <div className="platform-pagination">
      <span>Showing {first} to {last} of {meta.total} results</span>
      <div className="platform-pagination-actions">
        <button
          className="platform-page-pill"
          type="button"
          aria-label="Previous page"
          disabled={loading || meta.page <= 1}
          onClick={() => onPageChange(meta.page - 1)}
        >
          <ChevronLeft size={15} aria-hidden="true" />
        </button>
        {pageNumbers.map((num) => (
          <button
            key={num}
            type="button"
            className={`platform-page-pill${num === meta.page ? ' is-active' : ''}`}
            aria-label={`Page ${num}`}
            aria-current={num === meta.page ? 'page' : undefined}
            disabled={loading}
            onClick={() => onPageChange(num)}
          >
            {num}
          </button>
        ))}
        <button
          className="platform-page-pill"
          type="button"
          aria-label="Next page"
          disabled={loading || meta.page >= pages}
          onClick={() => onPageChange(meta.page + 1)}
        >
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

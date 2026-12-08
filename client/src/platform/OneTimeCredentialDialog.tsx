import { useState } from 'react'
import { Check, Copy, X } from 'lucide-react'
import type { CreatedBusinessCredentials } from './platformApi'
import { PlatformDialog } from './components'

export function OneTimeCredentialDialog({
  credentials,
  onClose,
}: {
  credentials: CreatedBusinessCredentials
  onClose: () => void
}) {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')

  const copyPassword = async () => {
    setCopyError('')
    try {
      await navigator.clipboard.writeText(credentials.temporaryPassword)
      setCopied(true)
    } catch {
      setCopied(false)
      setCopyError('Clipboard access failed. Select and copy the password manually.')
    }
  }

  return (
    <PlatformDialog onClose={onClose} ariaLabelledBy="one-time-title">
        <div className="platform-dialog-header">
          <div>
            <h2 id="one-time-title">Business Admin created</h2>
            <p className="platform-dialog-copy">
              Share these credentials securely with {credentials.businessAdmin.name}. The temporary password will not be shown again and must be changed on first sign-in.
            </p>
          </div>
          <button className="platform-button" type="button" onClick={onClose} aria-label="Dismiss credentials">
            <X size={17} aria-hidden="true" />
          </button>
        </div>

        <div className="platform-dialog-body">
          <div className="platform-credential-box" style={{ marginTop: 0 }}>
          <div className="platform-credential-row">
            <span className="platform-cell-muted" style={{ marginTop: 0 }}>Business</span>
            <strong style={{ fontSize: 13.5 }}>{credentials.business.name}</strong>
          </div>
          <div className="platform-credential-row">
            <span className="platform-cell-muted" style={{ marginTop: 0 }}>Business Admin</span>
            <strong style={{ fontSize: 13.5 }}>{credentials.businessAdmin.name} · {credentials.businessAdmin.email}</strong>
          </div>
          <div className="platform-credential-row">
            <span className="platform-cell-muted" style={{ marginTop: 0 }}>Temporary password</span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <code>{credentials.temporaryPassword}</code>
              <button
                className="platform-button"
                type="button"
                onClick={() => void copyPassword()}
                aria-label="Copy temporary password"
              >
                {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
              </button>
            </div>
          </div>
        </div>

        {copied && (
          <p className="platform-card-detail" style={{ marginTop: 10, color: '#0057ff', fontWeight: 600 }} role="status">
            Temporary password copied to clipboard.
          </p>
        )}
          {copyError && (
            <p className="platform-table-error" style={{ marginTop: 10 }} role="alert">
              {copyError}
            </p>
          )}
        </div>

        <div className="platform-dialog-actions">
          <button className="platform-button platform-button-dark" type="button" onClick={onClose}>
            Done and dismiss
          </button>
        </div>
    </PlatformDialog>
  )
}

import { useState, type FormEvent } from 'react'
import { LockKeyhole, ShieldCheck } from 'lucide-react'
import { ApiError } from '../api/client'
import { authApi } from '../api/authApi'
import { useAuth } from '../hooks/useAuth'
import { PlatformPasswordInput } from './components'
import type { UserSession } from '../types'
import './platform.css'

export function PasswordChangePage({ onComplete }: { onComplete: (session: UserSession) => void }) {
  const { account, updateSession, logout } = useAuth()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<{ newPassword?: string; confirmPassword?: string }>({})
  const [submitting, setSubmitting] = useState(false)

  const validateNewPassword = (value: string) => {
    if (value && value.length < 8) return 'Password needs at least 8 characters.'
    return ''
  }

  const validateConfirmPassword = (value: string, target: string) => {
    if (value && value !== target) return 'Passwords do not match.'
    return ''
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      const session = await authApi.changePassword({ currentPassword, newPassword })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      updateSession(session)
      onComplete(session)
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        setError('Your sign-in has expired. Sign in again to continue.')
        await logout()
      } else {
        setError(caught instanceof Error ? caught.message : 'Unable to update your password.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="platform-password-stage">
      <section className="platform-dialog" style={{ width: 'min(460px, 100%)' }} aria-labelledby="password-change-title">
        <form className="platform-dialog-form" onSubmit={submit}>
          <div className="platform-dialog-body">
            <div className="platform-brand-mark" aria-hidden="true"><LockKeyhole size={20} /></div>
            <h1 id="password-change-title" style={{ marginTop: 16 }}>Choose a new password</h1>
            <p className="platform-dialog-copy">
              {account?.name ? `Welcome, ${account.name}. ` : ''}
              Change your temporary password to continue to Stockroom.
            </p>
            <div style={{ marginTop: 18 }}>
          <label className="platform-field">
            Temporary password
            <PlatformPasswordInput
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
            />
          </label>
          <label className="platform-field" style={{ marginTop: 14 }}>
            New password
            <PlatformPasswordInput
              autoComplete="new-password"
              value={newPassword}
              className={fieldErrors.newPassword ? 'platform-input-invalid' : ''}
              aria-invalid={Boolean(fieldErrors.newPassword)}
              aria-describedby={fieldErrors.newPassword ? 'pw-change-new-err' : undefined}
              onChange={(event) => {
                const val = event.target.value
                setNewPassword(val)
                if (fieldErrors.newPassword) {
                  setFieldErrors((prev) => ({ ...prev, newPassword: validateNewPassword(val) }))
                }
              }}
              onBlur={(event) => setFieldErrors((prev) => ({ ...prev, newPassword: validateNewPassword(event.target.value) }))}
              minLength={8}
              maxLength={72}
              required
            />
            {fieldErrors.newPassword && (
              <p id="pw-change-new-err" className="platform-field-error" role="alert">
                {fieldErrors.newPassword}
              </p>
            )}
          </label>
          <label className="platform-field" style={{ marginTop: 14 }}>
            Confirm new password
            <PlatformPasswordInput
              autoComplete="new-password"
              value={confirmPassword}
              className={fieldErrors.confirmPassword ? 'platform-input-invalid' : ''}
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              aria-describedby={fieldErrors.confirmPassword ? 'pw-change-confirm-err' : undefined}
              onChange={(event) => {
                const val = event.target.value
                setConfirmPassword(val)
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: validateConfirmPassword(val, newPassword) }))
                }
              }}
              onBlur={(event) =>
                setFieldErrors((prev) => ({ ...prev, confirmPassword: validateConfirmPassword(event.target.value, newPassword) }))
              }
              minLength={8}
              maxLength={72}
              required
            />
            {fieldErrors.confirmPassword && (
              <p id="pw-change-confirm-err" className="platform-field-error" role="alert">
                {fieldErrors.confirmPassword}
              </p>
            )}
          </label>
          <p className="platform-dialog-copy" style={{ margin: '10px 0 0' }}>
            Use at least 8 characters. Avoid common or predictable passwords.
          </p>
            {error && <p className="platform-table-error" style={{ marginTop: 14 }} role="alert">{error}</p>}
            </div>
          </div>
          <div className="platform-dialog-actions">
            <button
              className="platform-button"
              type="button"
              disabled={submitting}
              onClick={() => void logout()}
            >
              Sign out
            </button>
            <button className="platform-button platform-button-primary" type="submit" disabled={submitting}>
              <ShieldCheck size={16} aria-hidden="true" />
              {submitting ? 'Updating…' : 'Update password'}
            </button>
          </div>
        </form>
      </section>
    </main>
  )
}

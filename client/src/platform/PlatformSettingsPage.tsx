import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Check, LockKeyhole, LogOut, Save, Settings as SettingsIcon, Sliders, UserCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { authApi } from '../api/authApi'
import { useAuth } from '../hooks/useAuth'
import { platformApi } from './platformApi'
import { InlineError, PageHeading, PlatformPasswordInput } from './components'

export function PlatformSettingsPage() {
  const { account, session, updateSession, logout } = useAuth()
  const navigate = useNavigate()
  const [textSize, setTextSize] = useState<'sm' | 'md' | 'lg'>(() => {
    const saved = localStorage.getItem('sr_platform_text_size')
    return saved === 'sm' || saved === 'lg' ? saved : 'md'
  })
  const [compactSidebar, setCompactSidebar] = useState(() => localStorage.getItem('sr_platform_compact') === 'true')

  const updateAppearance = (nextSize: 'sm' | 'md' | 'lg', nextCompact: boolean) => {
    setTextSize(nextSize)
    setCompactSidebar(nextCompact)
    localStorage.setItem('sr_platform_text_size', nextSize)
    localStorage.setItem('sr_platform_compact', String(nextCompact))
    window.dispatchEvent(new CustomEvent('stockroom:platform-prefs'))
  }

  // Profile
  const [profileName, setProfileName] = useState(account?.name || '')
  const [initialProfileName, setInitialProfileName] = useState(account?.name || '')
  const [profileEmail, setProfileEmail] = useState(account?.email || '')
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileSaved, setProfileSaved] = useState('')

  // Password
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwSaving, setPwSaving] = useState(false)
  const [pwError, setPwError] = useState('')
  const [pwFieldErrors, setPwFieldErrors] = useState<{ newPassword?: string; confirmPassword?: string }>({})
  const [pwSaved, setPwSaved] = useState('')

  // Platform settings
  const [platformName, setPlatformName] = useState('StockRoom')
  const [supportEmail, setSupportEmail] = useState('info@aflix.co.in')
  const [defaultCurrency, setDefaultCurrency] = useState('INR')
  const [defaultTrialDays, setDefaultTrialDays] = useState(14)
  const [allowSelfSignup, setAllowSelfSignup] = useState(false)
  const [maintenanceMode, setMaintenanceMode] = useState(false)
  const [initialSettings, setInitialSettings] = useState({
    platformName: 'StockRoom',
    supportEmail: 'info@aflix.co.in',
    defaultCurrency: 'INR',
    defaultTrialDays: 14,
    allowSelfSignup: false,
    maintenanceMode: false,
  })
  const [loading, setLoading] = useState(true)
  const [settingsSaving, setSettingsSaving] = useState(false)
  const [settingsError, setSettingsError] = useState('')
  const [settingsSaved, setSettingsSaved] = useState('')

  const loadSettings = useCallback(async () => {
    setLoading(true)
    setSettingsError('')
    try {
      const data = await platformApi.getSettings()
      setProfileName(data.profile.name)
      setInitialProfileName(data.profile.name)
      setProfileEmail(data.profile.email)
      setPlatformName(data.settings.platformName)
      setSupportEmail(data.settings.supportEmail)
      setDefaultCurrency(data.settings.defaultCurrency)
      setDefaultTrialDays(data.settings.defaultTrialDays)
      setAllowSelfSignup(data.settings.allowSelfSignup)
      setMaintenanceMode(data.settings.maintenanceMode)
      setInitialSettings(data.settings)
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Unable to load platform settings.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSettings()
  }, [loadSettings])

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault()
    if (profileSaving) return
    setProfileSaving(true)
    setProfileError('')
    setProfileSaved('')
    try {
      const result = await platformApi.updateSettings({ profile: { name: profileName } })
      setProfileName(result.profile.name)
      setInitialProfileName(result.profile.name)
      if (session?.user) {
        updateSession({
          ...session,
          user: { ...session.user, name: result.profile.name },
        })
      }
      setProfileSaved('Profile updated.')
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to update profile.')
    } finally {
      setProfileSaving(false)
    }
  }

  const savePassword = async (e: FormEvent) => {
    e.preventDefault()
    if (pwSaving) return
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.')
      return
    }
    setPwSaving(true)
    setPwError('')
    setPwSaved('')
    try {
      const updatedSession = await authApi.changePassword({ currentPassword, newPassword })
      updateSession(updatedSession)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPwSaved('Password changed successfully.')
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Unable to change password.')
    } finally {
      setPwSaving(false)
    }
  }

  const savePlatformSettings = async (e: FormEvent) => {
    e.preventDefault()
    if (settingsSaving) return
    setSettingsSaving(true)
    setSettingsError('')
    setSettingsSaved('')
    try {
      const result = await platformApi.updateSettings({
        settings: {
          platformName,
          supportEmail,
          defaultCurrency,
          defaultTrialDays,
          allowSelfSignup,
          maintenanceMode,
        },
      })
      setPlatformName(result.settings.platformName)
      setSupportEmail(result.settings.supportEmail)
      setDefaultCurrency(result.settings.defaultCurrency)
      setDefaultTrialDays(result.settings.defaultTrialDays)
      setAllowSelfSignup(result.settings.allowSelfSignup)
      setMaintenanceMode(result.settings.maintenanceMode)
      setInitialSettings(result.settings)
      setSettingsSaved('Platform settings saved.')
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Unable to save platform settings.')
    } finally {
      setSettingsSaving(false)
    }
  }

  const isProfileDirty = profileName.trim() !== initialProfileName.trim()
  const isSettingsDirty =
    platformName !== initialSettings.platformName ||
    supportEmail !== initialSettings.supportEmail ||
    defaultCurrency !== initialSettings.defaultCurrency ||
    defaultTrialDays !== initialSettings.defaultTrialDays ||
    allowSelfSignup !== initialSettings.allowSelfSignup ||
    maintenanceMode !== initialSettings.maintenanceMode

  return (
    <>
      <PageHeading
        eyebrow={<>Platform <span>/</span> <strong>Settings</strong></>}
        title="Settings"
        description="Manage your Super Admin profile, security credentials, and global StockRoom platform configuration."
      />

      <div className="platform-settings-grid">
        {/* Profile Card */}
        <section className="platform-settings-card" aria-labelledby="settings-profile-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="platform-card-icon"><UserCheck size={18} aria-hidden="true" /></span>
            <div>
              <h2 id="settings-profile-title">Super Admin Profile</h2>
              <span className="platform-cell-muted">Update your account display name</span>
            </div>
          </div>

          <form onSubmit={saveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label className="platform-field">
              Full Name
              <input
                type="text"
                value={profileName}
                onChange={(e) => {
                  setProfileName(e.target.value)
                  setProfileSaved('')
                }}
                minLength={2}
                maxLength={120}
                required
              />
            </label>

            <label className="platform-field">
              Email Address
              <input type="email" value={profileEmail} disabled />
            </label>

            {profileError && <InlineError message={profileError} />}
            {profileSaved && (
              <div className="platform-success-banner" role="status">
                <Check size={15} aria-hidden="true" />
                <span>{profileSaved}</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4, marginTop: 'auto' }}>
              <button className="platform-button platform-button-primary" type="submit" disabled={profileSaving || loading || !isProfileDirty}>
                <Save size={15} aria-hidden="true" />
                <span>{profileSaving ? 'Saving…' : 'Save Profile'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Change Password Card */}
        <section className="platform-settings-card" aria-labelledby="settings-password-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="platform-card-icon"><LockKeyhole size={18} aria-hidden="true" /></span>
            <div>
              <h2 id="settings-password-title">Change Password</h2>
              <span className="platform-cell-muted">Keep your Super Admin account secure</span>
            </div>
          </div>

          <form onSubmit={savePassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label className="platform-field">
              Current Password
              <PlatformPasswordInput
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value)
                  setPwError('')
                  setPwSaved('')
                }}
                required
              />
            </label>

            <label className="platform-field">
              New Password
              <PlatformPasswordInput
                autoComplete="new-password"
                value={newPassword}
                className={pwFieldErrors.newPassword ? 'platform-input-invalid' : ''}
                aria-invalid={Boolean(pwFieldErrors.newPassword)}
                aria-describedby={pwFieldErrors.newPassword ? 'settings-new-pw-err' : undefined}
                onChange={(e) => {
                  const val = e.target.value
                  setNewPassword(val)
                  setPwError('')
                  setPwSaved('')
                  if (pwFieldErrors.newPassword) {
                    setPwFieldErrors((prev) => ({
                      ...prev,
                      newPassword: val && val.length < 8 ? 'Password needs at least 8 characters.' : '',
                    }))
                  }
                }}
                onBlur={(e) => {
                  const val = e.target.value
                  setPwFieldErrors((prev) => ({
                    ...prev,
                    newPassword: val && val.length < 8 ? 'Password needs at least 8 characters.' : '',
                  }))
                }}
                minLength={8}
                maxLength={72}
                required
              />
              {pwFieldErrors.newPassword && (
                <p id="settings-new-pw-err" className="platform-field-error" role="alert">
                  {pwFieldErrors.newPassword}
                </p>
              )}
            </label>

            <label className="platform-field">
              Confirm New Password
              <PlatformPasswordInput
                autoComplete="new-password"
                value={confirmPassword}
                className={pwFieldErrors.confirmPassword ? 'platform-input-invalid' : ''}
                aria-invalid={Boolean(pwFieldErrors.confirmPassword)}
                aria-describedby={pwFieldErrors.confirmPassword ? 'settings-confirm-pw-err' : undefined}
                onChange={(e) => {
                  const val = e.target.value
                  setConfirmPassword(val)
                  setPwError('')
                  setPwSaved('')
                  if (pwFieldErrors.confirmPassword) {
                    setPwFieldErrors((prev) => ({
                      ...prev,
                      confirmPassword: val && val !== newPassword ? 'Passwords do not match.' : '',
                    }))
                  }
                }}
                onBlur={(e) => {
                  const val = e.target.value
                  setPwFieldErrors((prev) => ({
                    ...prev,
                    confirmPassword: val && val !== newPassword ? 'Passwords do not match.' : '',
                  }))
                }}
                minLength={8}
                maxLength={72}
                required
              />
              {pwFieldErrors.confirmPassword && (
                <p id="settings-confirm-pw-err" className="platform-field-error" role="alert">
                  {pwFieldErrors.confirmPassword}
                </p>
              )}
            </label>

            {pwError && <InlineError message={pwError} />}
            {pwSaved && (
              <div className="platform-success-banner" role="status">
                <Check size={15} aria-hidden="true" />
                <span>{pwSaved}</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4, marginTop: 'auto' }}>
              <button className="platform-button platform-button-dark" type="submit" disabled={pwSaving}>
                <LockKeyhole size={15} aria-hidden="true" />
                <span>{pwSaving ? 'Updating…' : 'Update Password'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Appearance Preferences Card */}
        <section className="platform-settings-card" style={{ gridColumn: '1 / -1' }} aria-labelledby="settings-appearance-title">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="platform-card-icon"><Sliders size={18} aria-hidden="true" /></span>
              <div>
                <h2 id="settings-appearance-title">Appearance</h2>
                <span className="platform-cell-muted">Saved on this device</span>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 12.5, color: 'var(--pl-slate)', fontWeight: 600 }}>
                {account?.name || 'Super Admin'} · {account?.email}
              </span>
              <button
                type="button"
                className="platform-button"
                onClick={async () => {
                  await logout()
                  navigate('/login', { replace: true })
                }}
              >
                <LogOut size={14} aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14, paddingTop: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 14px', borderRadius: 12, border: '1px solid var(--pl-border)', background: 'var(--pl-bg)' }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Text size</div>
                <div style={{ fontSize: 12, color: 'var(--pl-muted)' }}>Adjust platform console density</div>
              </div>
              <div className="platform-segmented" role="radiogroup" aria-label="Text size">
                {[
                  { key: 'sm' as const, label: 'Small' },
                  { key: 'md' as const, label: 'Default' },
                  { key: 'lg' as const, label: 'Large' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={textSize === opt.key}
                    className={textSize === opt.key ? 'is-active' : ''}
                    onClick={() => updateAppearance(opt.key, compactSidebar)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 14px', borderRadius: 12, border: '1px solid var(--pl-border)', background: 'var(--pl-bg)' }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Compact sidebar</div>
                <div style={{ fontSize: 12, color: 'var(--pl-muted)' }}>Collapse navigation labels to icons</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={compactSidebar}
                aria-label="Toggle compact sidebar"
                className={`platform-switch${compactSidebar ? ' is-on' : ''}`}
                onClick={() => updateAppearance(textSize, !compactSidebar)}
              />
            </div>
          </div>
        </section>

        {/* Global Platform Settings Card */}
        <section
          className="platform-settings-card"
          style={{ gridColumn: '1 / -1' }}
          aria-labelledby="settings-platform-title"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="platform-card-icon"><SettingsIcon size={18} aria-hidden="true" /></span>
            <div>
              <h2 id="settings-platform-title">Platform Configuration</h2>
              <span className="platform-cell-muted">Defaults applied across StockRoom workspaces</span>
            </div>
          </div>

          <form onSubmit={savePlatformSettings} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="platform-form-grid">
              <label className="platform-field">
                Platform Name
                <input
                  type="text"
                  value={platformName}
                  onChange={(e) => {
                    setPlatformName(e.target.value)
                    setSettingsSaved('')
                  }}
                  minLength={2}
                  maxLength={80}
                  required
                />
              </label>

              <label className="platform-field">
                Support Email
                <input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => {
                    setSupportEmail(e.target.value)
                    setSettingsSaved('')
                  }}
                  required
                />
              </label>

              <label className="platform-field">
                Default Currency (3-letter)
                <input
                  type="text"
                  maxLength={3}
                  value={defaultCurrency}
                  onChange={(e) => {
                    setDefaultCurrency(e.target.value.toUpperCase())
                    setSettingsSaved('')
                  }}
                  required
                />
              </label>

              <label className="platform-field">
                Default Trial Days
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={defaultTrialDays}
                  onChange={(e) => {
                    setDefaultTrialDays(Number(e.target.value))
                    setSettingsSaved('')
                  }}
                  required
                />
              </label>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <label className="platform-checkbox-pill">
                <input
                  type="checkbox"
                  checked={allowSelfSignup}
                  onChange={(e) => {
                    setAllowSelfSignup(e.target.checked)
                    setSettingsSaved('')
                  }}
                />
                <span>Allow Self-Service Business Signup</span>
              </label>

              <label className="platform-checkbox-pill">
                <input
                  type="checkbox"
                  checked={maintenanceMode}
                  onChange={(e) => {
                    setMaintenanceMode(e.target.checked)
                    setSettingsSaved('')
                  }}
                />
                <span>Maintenance Mode Banner</span>
              </label>
            </div>

            {settingsError && <InlineError message={settingsError} />}
            {settingsSaved && (
              <div className="platform-success-banner" role="status">
                <Check size={15} aria-hidden="true" />
                <span>{settingsSaved}</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="platform-button platform-button-primary" type="submit" disabled={settingsSaving || loading || !isSettingsDirty}>
                <Save size={15} aria-hidden="true" />
                <span>{settingsSaving ? 'Saving…' : 'Save Platform Settings'}</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </>
  )
}

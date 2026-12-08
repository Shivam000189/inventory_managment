import { useState, type FormEvent } from 'react'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { platformApi, type CreateBusinessInput, type CreatedBusinessCredentials } from './platformApi'
import { InlineError, PlatformDialog, PlatformSelect } from './components'
import { displayIndustry } from './platformUtils'

const INDUSTRIES = [
  'grocery', 'pharmacy', 'electronics', 'clothing', 'hardware',
  'automotive', 'other',
]
const BUSINESS_TYPES: { value: string; label: string }[] = [
  { value: 'retail', label: 'Retail' },
  { value: 'wholesale', label: 'Wholesale' },
  { value: 'retailwholesale', label: 'Retail & Wholesale' },
  { value: 'manufacturing', label: 'Manufacturing' },
  { value: 'service', label: 'Service' },
  { value: 'other', label: 'Other' },
]

const EMPTY_FORM: CreateBusinessInput = {
  name: '',
  industry: '',
  businessType: '',
  country: '',
  currency: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  gstin: '',
  adminName: '',
  adminEmail: '',
}

export function CreateBusinessDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: (credentials: CreatedBusinessCredentials) => void
}) {
  const [form, setForm] = useState<CreateBusinessInput>(EMPTY_FORM)
  const [showOptional, setShowOptional] = useState(false)
  const [touched, setTouched] = useState<Partial<Record<keyof CreateBusinessInput, boolean>>>({})
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof CreateBusinessInput, string>>>({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const validateField = (key: keyof CreateBusinessInput, value: string): string => {
    const trimmed = value.trim()
    if ((key === 'name' || key === 'country' || key === 'adminName') && !trimmed) {
      return 'This field is required.'
    }
    if (key === 'currency') {
      if (!trimmed) return 'Currency is required.'
      if (!/^[A-Za-z]{3}$/.test(trimmed)) return 'Enter a 3-letter currency code (e.g. INR, USD).'
    }
    if (key === 'adminEmail') {
      if (!trimmed) return 'Admin email is required.'
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'Enter a valid email address.'
    }
    if (key === 'email' && trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return 'Enter a valid email address.'
    }
    return ''
  }

  const update = (key: keyof CreateBusinessInput, value: string) => {
    setForm((current) => ({ ...current, [key]: value }))
    setTouched((prev) => ({ ...prev, [key]: true }))
    setError('')
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: validateField(key, value) }))
    }
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError('')
    try {
      const result = await platformApi.createBusiness(form)
      if (
        !result ||
        typeof result.temporaryPassword !== 'string' ||
        !result.temporaryPassword ||
        !result.business ||
        typeof result.business.id !== 'string' ||
        typeof result.business.name !== 'string' ||
        !result.businessAdmin ||
        typeof result.businessAdmin.id !== 'string' ||
        typeof result.businessAdmin.name !== 'string' ||
        typeof result.businessAdmin.email !== 'string'
      ) {
        throw new Error('The server returned an invalid business-creation response. Contact support before signing in.')
      }
      onCreated(result)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to create the business.')
    } finally {
      setSubmitting(false)
    }
  }

  const textField = (
    label: string,
    key: keyof CreateBusinessInput,
    required = false,
    type = 'text',
    maxLength?: number,
  ) => {
    const fieldError = fieldErrors[key]
    const errId = `create-biz-${key}-err`
    return (
      <label className="platform-field" key={key}>
        <span>
          {label}
          {!required && <span className="platform-optional-tag">(optional)</span>}
        </span>
        <input
          type={type}
          value={form[key] || ''}
          className={fieldError ? 'platform-input-invalid' : ''}
          aria-invalid={Boolean(fieldError)}
          aria-describedby={fieldError ? errId : undefined}
          onChange={(event) => update(key, key === 'currency' ? event.target.value.toUpperCase() : event.target.value)}
          onBlur={(event) => {
            if (!touched[key] && !event.target.value.trim()) return
            const msg = validateField(key, event.target.value)
            setFieldErrors((prev) => ({ ...prev, [key]: msg }))
          }}
          required={required}
          maxLength={maxLength}
        />
        {fieldError && (
          <p id={errId} className="platform-field-error" role="alert">
            {fieldError}
          </p>
        )}
      </label>
    )
  }

  return (
    <PlatformDialog onClose={onClose} disabled={submitting} ariaLabelledBy="create-business-title">
        <div className="platform-dialog-header">
          <div>
            <h2 id="create-business-title">Create a business</h2>
            <p className="platform-dialog-copy">
              Provision the business workspace and its initial Business Admin. The temporary password is shown once.
            </p>
          </div>
          <button className="platform-button" type="button" onClick={onClose} disabled={submitting} aria-label="Close dialog">
            <X size={17} aria-hidden="true" />
          </button>
        </div>
        <form className="platform-dialog-form" onSubmit={submit}>
          <div className="platform-dialog-body">
            <div className="platform-dialog-section" style={{ marginTop: 0, paddingTop: 0, borderTop: 0 }}>
              <h3 className="platform-dialog-section-title">Business Details</h3>
              <div className="platform-form-stack">
                {textField('Business name', 'name', true, 'text', 160)}
                <label className="platform-field">
                  <span>Industry</span>
                  <PlatformSelect
                    ariaLabel="Industry"
                    value={form.industry}
                    onChange={(value) => update('industry', value)}
                    placeholder="Select industry"
                    required
                    options={INDUSTRIES.map((industry) => ({ value: industry, label: displayIndustry(industry) }))}
                  />
                </label>
                <label className="platform-field">
                  <span>Business type</span>
                  <PlatformSelect
                    ariaLabel="Business type"
                    value={form.businessType}
                    onChange={(value) => update('businessType', value)}
                    placeholder="Select business type"
                    required
                    options={BUSINESS_TYPES}
                  />
                </label>
                {textField('Country', 'country', true, 'text', 100)}
                {textField('Currency (3-letter code)', 'currency', true, 'text', 3)}
              </div>
            </div>

            <div className="platform-dialog-section">
              <button
                type="button"
                className="platform-collapsible-toggle"
                aria-expanded={showOptional}
                onClick={() => setShowOptional((prev) => !prev)}
              >
                <span>Optional business details (contact, address, GSTIN)</span>
                {showOptional ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
              </button>
              {showOptional && (
                <div className="platform-form-stack" style={{ marginTop: 14 }}>
                  {textField('Business email', 'email', false, 'email', 254)}
                  {textField('Phone', 'phone', false, 'tel', 40)}
                  {textField('Address', 'address', false, 'text', 240)}
                  {textField('City', 'city', false, 'text', 100)}
                  {textField('State / region', 'state', false, 'text', 100)}
                  {textField('GSTIN', 'gstin', false, 'text', 40)}
                </div>
              )}
            </div>

            <div className="platform-dialog-section">
              <h3 className="platform-dialog-section-title">Initial Business Admin</h3>
              <div className="platform-form-stack">
                {textField('Business Admin name', 'adminName', true, 'text', 120)}
                {textField('Business Admin email', 'adminEmail', true, 'email', 254)}
              </div>
            </div>

            {error && <div style={{ marginTop: 14 }}><InlineError message={error} /></div>}
          </div>
          <div className="platform-dialog-actions">
            <button className="platform-button" type="button" onClick={onClose} disabled={submitting}>Cancel</button>
            <button className="platform-button platform-button-primary" type="submit" disabled={submitting}>
              {submitting ? 'Creating…' : 'Create business'}
            </button>
          </div>
        </form>
    </PlatformDialog>
  )
}

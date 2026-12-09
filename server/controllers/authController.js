import { User } from '../models/index.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { ok } from '../utils/respond.js'
import { attachSession, clearSessionCookies, newCsrfToken } from '../utils/cookies.js'
import { env } from '../config/env.js'
import { verifyToken } from '../utils/token.js'
import { audit } from '../utils/audit.js'
import * as authService from '../services/authService.js'

/** Adds the httpOnly session cookie + CSRF token to a service session result. */
function withCookies(res, session) {
  const { csrfToken } = attachSession(res, { token: session.token })
  const { token: _omitted, ...safeSession } = session
  return { ...safeSession, csrfToken }
}

export const loginController = asyncHandler(async (req, res) => {
  const session = await authService.login(req.body);
  ok(res, withCookies(res, session), 'Signed in.')
})

export const meController = asyncHandler(async (req, res) => {
  const session = await authService.currentSession(req.user)
  const { token, ...safeSession } = session
  // Make sure a cookie session always has a matching CSRF token to submit.
  const csrfToken = req.cookies?.[env.cookie.csrfName] || newCsrfToken()
  if (!req.cookies?.[env.cookie.csrfName]) {
    attachSession(res, { token, csrfToken })
  }
  ok(res, { ...safeSession, csrfToken })
})

export const onboardingController = asyncHandler(async (req, res) => {
  const session = await authService.updateOnboarding(req.user, req.body)
  ok(res, withCookies(res, session), req.body.complete ? 'Onboarding completed.' : 'Onboarding progress saved.')
})

export const changePasswordController = asyncHandler(async (req, res) => {
  const session = await authService.changePassword(req.user, req.body)
  await audit(null, req, { action: 'auth.password_change', entity: 'user', entityId: String(req.user._id) }).catch(() => {})
  ok(res, withCookies(res, session), 'Password updated. You are now signed in.')
})

export const logoutController = asyncHandler(async (req, res) => {
  clearSessionCookies(res)
  ok(res, { loggedOut: true }, 'Signed out.')
})

/** Signs the account out of every device by invalidating all issued tokens. */
export const logoutAllController = asyncHandler(async (req, res) => {
  const token = req.cookies?.[env.cookie.name] ||
    (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7).trim() : null)
  if (token) {
    try {
      const payload = verifyToken(token)
      const user = await User.findById(payload.sub)
      if (user) {
        await authService.revokeAllSessions(user)
        await audit(null, { ...req, businessId: user.business, auth: { userId: String(user._id) } }, {
          action: 'auth.logout_all',
          entity: 'user',
          entityId: String(user._id),
        }).catch(() => {})
      }
    } catch {
      /* invalid token - nothing to revoke, still clear the cookie */
    }
  }
  clearSessionCookies(res)
  ok(res, { loggedOut: true }, 'Signed out of all devices.')
})

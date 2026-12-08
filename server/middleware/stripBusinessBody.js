/**
 * Defense-in-depth middleware for business-scoped routers:
 * strips untrusted tenant identifiers from req.body so businessId can only
 * come from req.businessId (derived from the authenticated DB user).
 */
export function stripBusinessFromBody(req, _res, next) {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    delete req.body.business
    delete req.body.businessId
    delete req.body.business_id
  }
  next()
}

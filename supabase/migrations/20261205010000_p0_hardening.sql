-- P0 Hardening Migration (Task 1 & Task 2)

-- Task 1: Backfill pharmacy batch & prescription permissions onto existing roles of pharmacy businesses
UPDATE roles r
SET permissions = (
  SELECT jsonb_agg(DISTINCT elem)
  FROM jsonb_array_elements_text(
    COALESCE(r.permissions, '[]'::jsonb) ||
    CASE
      WHEN r.role_id = 'ROLE-ADMIN' THEN '["view_batches","manage_batches","dispose_batches","view_prescriptions","manage_prescriptions"]'::jsonb
      WHEN r.role_id = 'ROLE-PHARMACIST' THEN '["view_batches","view_prescriptions","manage_prescriptions"]'::jsonb
      WHEN r.role_id = 'ROLE-PHARMA-STOCKIST' THEN '["view_batches","manage_batches","dispose_batches"]'::jsonb
      ELSE '[]'::jsonb
    END
  ) AS elem
)
FROM businesses b
WHERE b.id = r.business_id
  AND (
    LOWER(COALESCE(b.industry, '')) LIKE '%pharma%'
    OR LOWER(COALESCE(b.business_type, '')) LIKE '%pharma%'
    OR ('batches' = ANY(COALESCE(b.enabled_modules, ARRAY[]::text[])))
    OR ('prescriptions' = ANY(COALESCE(b.enabled_modules, ARRAY[]::text[])))
  )
  AND r.role_id IN ('ROLE-ADMIN', 'ROLE-PHARMACIST', 'ROLE-PHARMA-STOCKIST');

-- Task 2A: Shared idempotency_keys table & lookup indexes
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  user_id uuid,
  scope text NOT NULL,
  idempotency_key text NOT NULL,
  request_fingerprint text NOT NULL,
  status text NOT NULL DEFAULT 'in_progress',
  response_status int,
  response_body jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '48 hours',
  UNIQUE (business_id, scope, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_idem_expires ON idempotency_keys (expires_at);
CREATE INDEX IF NOT EXISTS idx_payments_business_ref ON payments (business_id, reference_id);
CREATE INDEX IF NOT EXISTS idx_refunds_business_return ON refunds (business_id, return_id);

-- Task 2F: Audit logs table
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  user_id uuid,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  before jsonb,
  after jsonb,
  ip text,
  request_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_business_created ON audit_logs (business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs (business_id, entity, entity_id);

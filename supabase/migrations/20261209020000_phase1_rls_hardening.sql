-- ============================================================================
-- Phase 1: RLS Hardening
-- Removes over-privileged FOR ALL TO authenticated policies from 20261208,
-- enforces businesses.status = 'active' in current_business_id(), restricts
-- notifications by recipient_id, and protects businesses.status/owner_id.
-- ============================================================================

-- 1. Helper: current_user_id() from JWT sub claim
CREATE OR REPLACE FUNCTION public.current_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
    SELECT CASE
        WHEN NULLIF(auth.jwt() ->> 'sub', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN (auth.jwt() ->> 'sub')::uuid
        ELSE NULL
    END;
$$;

-- 2. Harden current_business_id() to enforce businesses.status = 'active'
--    (and active user status when sub claim is present)
CREATE OR REPLACE FUNCTION public.current_business_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT b.id
    FROM public.businesses b
    WHERE b.id = (
        CASE
            WHEN NULLIF(auth.jwt() ->> 'business_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            THEN (auth.jwt() ->> 'business_id')::uuid
            ELSE NULL
        END
    )
      AND b.status = 'active'
      AND (
          public.current_user_id() IS NULL
          OR EXISTS (
              SELECT 1
              FROM public.users u
              WHERE u.id = public.current_user_id()
                AND u.status = 'active'
                AND u.business_id = b.id
          )
      );
$$;

-- 3. Ensure invoice_sequences is locked down to service_role only
ALTER TABLE public.invoice_sequences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "service_role_all_invoice_sequences" ON public.invoice_sequences;
CREATE POLICY "service_role_all_invoice_sequences" ON public.invoice_sequences
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 4. Restrict businesses UPDATE so status, owner_id, deactivated_at, deactivated_by, id cannot be overwritten
REVOKE UPDATE ON public.businesses FROM authenticated;
GRANT UPDATE (
    name,
    industry,
    business_type,
    phone,
    email,
    address,
    city,
    state,
    country,
    currency,
    gstin,
    enabled_modules,
    settings
) ON public.businesses TO authenticated;

DROP POLICY IF EXISTS "tenant_select_businesses" ON public.businesses;
CREATE POLICY "tenant_select_businesses" ON public.businesses
    FOR SELECT TO authenticated
    USING (id = public.current_business_id());

DROP POLICY IF EXISTS "tenant_update_businesses" ON public.businesses;
CREATE POLICY "tenant_update_businesses" ON public.businesses
    FOR UPDATE TO authenticated
    USING (
        id = public.current_business_id()
        AND public.current_app_role() = 'owner'
    )
    WITH CHECK (
        id = public.current_business_id()
        AND public.current_app_role() = 'owner'
        AND status = 'active'
    );

-- 5. Remove dangerous FOR ALL TO authenticated policies on all 17 tenant tables
--    and replace with least-privilege read-only SELECT (mutations via backend/RPCs)
DO $$
DECLARE
    ro_table TEXT;
BEGIN
    FOREACH ro_table IN ARRAY ARRAY[
        'roles',
        'members',
        'suppliers',
        'customers',
        'products',
        'sales_orders',
        'purchase_orders',
        'receivings',
        'returns',
        'refunds',
        'payments',
        'stock_transactions',
        'product_imports',
        'product_batches',
        'prescriptions'
    ]
    LOOP
        IF to_regclass(format('public.%I', ro_table)) IS NOT NULL THEN
            EXECUTE format('DROP POLICY IF EXISTS "tenant_isolation_%s" ON public.%I;', ro_table, ro_table);
            EXECUTE format('DROP POLICY IF EXISTS "tenant_select_%s" ON public.%I;', ro_table, ro_table);
            EXECUTE format(
                'CREATE POLICY "tenant_select_%s" ON public.%I FOR SELECT TO authenticated USING (business_id = public.current_business_id());',
                ro_table,
                ro_table
            );
        END IF;
    END LOOP;
END $$;

-- 6. audit_logs: drop FOR ALL, allow SELECT only for business owner (immutable from client)
DROP POLICY IF EXISTS "tenant_isolation_audit_logs" ON public.audit_logs;
DROP POLICY IF EXISTS "tenant_select_audit_logs" ON public.audit_logs;
CREATE POLICY "tenant_select_audit_logs" ON public.audit_logs
    FOR SELECT TO authenticated
    USING (
        business_id = public.current_business_id()
        AND public.current_app_role() = 'owner'
    );

-- 7. notifications: drop FOR ALL, restrict SELECT and UPDATE by recipient_id
DROP POLICY IF EXISTS "tenant_isolation_notifications" ON public.notifications;
DROP POLICY IF EXISTS "tenant_select_notifications" ON public.notifications;
CREATE POLICY "tenant_select_notifications" ON public.notifications
    FOR SELECT TO authenticated
    USING (
        business_id = public.current_business_id()
        AND recipient_id = public.current_user_id()
    );

DROP POLICY IF EXISTS "tenant_update_notifications" ON public.notifications;
CREATE POLICY "tenant_update_notifications" ON public.notifications
    FOR UPDATE TO authenticated
    USING (
        business_id = public.current_business_id()
        AND recipient_id = public.current_user_id()
    )
    WITH CHECK (
        business_id = public.current_business_id()
        AND recipient_id = public.current_user_id()
    );

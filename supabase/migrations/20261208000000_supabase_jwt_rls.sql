-- ============================================================================
-- Migration: Enable JWT-based Row Level Security (RLS) for Direct Supabase Access
-- Allows the frontend (using Edge-Function-issued Supabase JWTs) to query
-- tenant-scoped tables via PostgREST while strictly isolating by business_id.
-- ============================================================================

-- 1. Helper functions reading custom JWT claims
CREATE OR REPLACE FUNCTION public.current_business_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(auth.jwt() ->> 'business_id', '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT auth.jwt() ->> 'app_role';
$$;

-- 2. Lock down non-tenant / system tables to service_role only
DO $$
DECLARE
  sys_table TEXT;
BEGIN
  FOREACH sys_table IN ARRAY ARRAY[
    'users',
    'platform_audit_events',
    'subscription_plans',
    'business_subscriptions',
    'platform_settings',
    'idempotency_keys',
    'invoice_sequences'
  ]
  LOOP
    IF to_regclass(format('public.%I', sys_table)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', sys_table);
      EXECUTE format('DROP POLICY IF EXISTS "service_role_all_%s" ON public.%I;', sys_table, sys_table);
      EXECUTE format('CREATE POLICY "service_role_all_%s" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);', sys_table, sys_table);
    END IF;
  END LOOP;
END $$;

-- 3. Businesses table: authenticated users can read/update only their own business
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_all_businesses" ON public.businesses;
CREATE POLICY "service_role_all_businesses" ON public.businesses
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "tenant_select_businesses" ON public.businesses;
CREATE POLICY "tenant_select_businesses" ON public.businesses
  FOR SELECT TO authenticated
  USING (id = public.current_business_id());

DROP POLICY IF EXISTS "tenant_update_businesses" ON public.businesses;
CREATE POLICY "tenant_update_businesses" ON public.businesses
  FOR UPDATE TO authenticated
  USING (id = public.current_business_id() AND public.current_app_role() = 'owner')
  WITH CHECK (id = public.current_business_id() AND public.current_app_role() = 'owner');

-- 4. Tenant-scoped tables: isolate by business_id = public.current_business_id()
DO $$
DECLARE
  tenant_table TEXT;
BEGIN
  FOREACH tenant_table IN ARRAY ARRAY[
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
    'notifications',
    'product_imports',
    'product_batches',
    'prescriptions',
    'audit_logs'
  ]
  LOOP
    IF to_regclass(format('public.%I', tenant_table)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tenant_table);

      EXECUTE format('DROP POLICY IF EXISTS "service_role_all_%s" ON public.%I;', tenant_table, tenant_table);
      EXECUTE format('CREATE POLICY "service_role_all_%s" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);', tenant_table, tenant_table);

      EXECUTE format('DROP POLICY IF EXISTS "tenant_isolation_%s" ON public.%I;', tenant_table, tenant_table);
      EXECUTE format(
        'CREATE POLICY "tenant_isolation_%s" ON public.%I FOR ALL TO authenticated USING (business_id = public.current_business_id()) WITH CHECK (business_id = public.current_business_id());',
        tenant_table,
        tenant_table
      );
    END IF;
  END LOOP;
END $$;

-- ============================================================================
-- Phase 1: Schema Reconciliation, Type Safety, Unique & Non-Negative Constraints
-- Forward-only migration: reconciles schema.sql drift with migrations/ and
-- enforces database-level invariants across stock, pricing, payments, and refunds.
-- ============================================================================

-- 1. Reconcile invoice_sequences (present in schema.sql, missing from migrations/)
CREATE TABLE IF NOT EXISTS public.invoice_sequences (
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    series TEXT NOT NULL DEFAULT 'POS',
    current_value BIGINT NOT NULL DEFAULT 0 CHECK (current_value >= 0),
    prefix TEXT NOT NULL DEFAULT 'INV',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (business_id, series)
);

CREATE INDEX IF NOT EXISTS idx_invoice_sequences_business
    ON public.invoice_sequences (business_id);

DROP TRIGGER IF EXISTS trg_update_updated_at_invoice_sequences ON public.invoice_sequences;
CREATE TRIGGER trg_update_updated_at_invoice_sequences
    BEFORE UPDATE ON public.invoice_sequences
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- 2. Reconcile sales_orders idempotency columns and partial unique index
ALTER TABLE public.sales_orders
    ADD COLUMN IF NOT EXISTS idempotency_key TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS request_fingerprint TEXT DEFAULT '';

CREATE UNIQUE INDEX IF NOT EXISTS uq_sales_orders_idempotency
    ON public.sales_orders (business_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL AND idempotency_key <> '';

-- 3. Reconcile products.is_active
ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_products_business_active
    ON public.products (business_id, is_active);

-- 4. Reconcile stock_transactions.created_by (preserving createdby compatibility)
ALTER TABLE public.stock_transactions
    ADD COLUMN IF NOT EXISTS created_by TEXT DEFAULT '';

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'stock_transactions'
          AND column_name = 'createdby'
    ) THEN
        UPDATE public.stock_transactions
        SET created_by = createdby
        WHERE (created_by IS NULL OR created_by = '')
          AND createdby IS NOT NULL
          AND createdby <> '';
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.sync_stock_transactions_created_by()
RETURNS TRIGGER AS $$
BEGIN
    IF (NEW.created_by IS NULL OR NEW.created_by = '') AND (NEW.createdby IS NOT NULL AND NEW.createdby <> '') THEN
        NEW.created_by := NEW.createdby;
    ELSIF (NEW.createdby IS NULL OR NEW.createdby = '') AND (NEW.created_by IS NOT NULL AND NEW.created_by <> '') THEN
        NEW.createdby := NEW.created_by;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'stock_transactions'
          AND column_name = 'createdby'
    ) THEN
        DROP TRIGGER IF EXISTS trg_sync_stock_tx_created_by ON public.stock_transactions;
        CREATE TRIGGER trg_sync_stock_tx_created_by
            BEFORE INSERT OR UPDATE ON public.stock_transactions
            FOR EACH ROW
            EXECUTE FUNCTION public.sync_stock_transactions_created_by();
    END IF;
END $$;

-- 5. Reconcile roles.permissions type safety (normalize jsonb -> TEXT[] if needed)
DO $$
DECLARE
    col_udt TEXT;
BEGIN
    SELECT udt_name INTO col_udt
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'roles'
      AND column_name = 'permissions';

    IF col_udt = 'jsonb' THEN
        ALTER TABLE public.roles ALTER COLUMN permissions DROP DEFAULT;
        ALTER TABLE public.roles
            ALTER COLUMN permissions TYPE TEXT[]
            USING CASE
                WHEN permissions IS NULL THEN ARRAY[]::TEXT[]
                WHEN jsonb_typeof(permissions) = 'array' THEN ARRAY(SELECT jsonb_array_elements_text(permissions))
                ELSE ARRAY[]::TEXT[]
            END;
    END IF;

    ALTER TABLE public.roles ALTER COLUMN permissions SET DEFAULT ARRAY[]::TEXT[];
    UPDATE public.roles SET permissions = ARRAY[]::TEXT[] WHERE permissions IS NULL;
    ALTER TABLE public.roles ALTER COLUMN permissions SET NOT NULL;

    -- Safely backfill pharmacy permissions using TEXT[] operations
    UPDATE public.roles r
    SET permissions = ARRAY(
        SELECT DISTINCT elem
        FROM unnest(
            COALESCE(r.permissions, ARRAY[]::TEXT[]) ||
            CASE
                WHEN r.role_id = 'ROLE-ADMIN' THEN ARRAY['view_batches','manage_batches','dispose_batches','view_prescriptions','manage_prescriptions']
                WHEN r.role_id = 'ROLE-PHARMACIST' THEN ARRAY['view_batches','view_prescriptions','manage_prescriptions']
                WHEN r.role_id = 'ROLE-PHARMA-STOCKIST' THEN ARRAY['view_batches','manage_batches','dispose_batches']
                ELSE ARRAY[]::TEXT[]
            END
        ) AS elem
    )
    FROM public.businesses b
    WHERE b.id = r.business_id
      AND (
          LOWER(COALESCE(b.industry, '')) LIKE '%pharma%'
          OR LOWER(COALESCE(b.business_type, '')) LIKE '%pharma%'
          OR ('batches' = ANY(COALESCE(b.enabled_modules, ARRAY[]::TEXT[])))
          OR ('prescriptions' = ANY(COALESCE(b.enabled_modules, ARRAY[]::TEXT[])))
      )
      AND r.role_id IN ('ROLE-ADMIN', 'ROLE-PHARMACIST', 'ROLE-PHARMA-STOCKIST');
END $$;

-- 6. Safe non-negative / positive CHECK constraints
DO $$
BEGIN
    -- products
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_current_stock_non_neg') THEN
        ALTER TABLE public.products ADD CONSTRAINT chk_products_current_stock_non_neg CHECK (current_stock >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_selling_price_non_neg') THEN
        ALTER TABLE public.products ADD CONSTRAINT chk_products_selling_price_non_neg CHECK (selling_price >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_purchase_price_non_neg') THEN
        ALTER TABLE public.products ADD CONSTRAINT chk_products_purchase_price_non_neg CHECK (purchase_price >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_mrp_non_neg') THEN
        ALTER TABLE public.products ADD CONSTRAINT chk_products_mrp_non_neg CHECK (mrp >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_minimum_stock_non_neg') THEN
        ALTER TABLE public.products ADD CONSTRAINT chk_products_minimum_stock_non_neg CHECK (minimum_stock >= 0);
    END IF;

    -- product_variants
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_product_variants_current_stock_non_neg') THEN
        ALTER TABLE public.product_variants ADD CONSTRAINT chk_product_variants_current_stock_non_neg CHECK (current_stock >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_product_variants_selling_price_non_neg') THEN
        ALTER TABLE public.product_variants ADD CONSTRAINT chk_product_variants_selling_price_non_neg CHECK (selling_price IS NULL OR selling_price >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_product_variants_purchase_price_non_neg') THEN
        ALTER TABLE public.product_variants ADD CONSTRAINT chk_product_variants_purchase_price_non_neg CHECK (purchase_price IS NULL OR purchase_price >= 0);
    END IF;

    -- product_batches
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_product_batches_current_stock_non_neg') THEN
        ALTER TABLE public.product_batches ADD CONSTRAINT chk_product_batches_current_stock_non_neg CHECK (current_stock >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_product_batches_mrp_non_neg') THEN
        ALTER TABLE public.product_batches ADD CONSTRAINT chk_product_batches_mrp_non_neg CHECK (mrp >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_product_batches_purchase_price_non_neg') THEN
        ALTER TABLE public.product_batches ADD CONSTRAINT chk_product_batches_purchase_price_non_neg CHECK (purchase_price >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_product_batches_selling_price_non_neg') THEN
        ALTER TABLE public.product_batches ADD CONSTRAINT chk_product_batches_selling_price_non_neg CHECK (selling_price >= 0);
    END IF;

    -- sales_orders
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sales_orders_subtotal_non_neg') THEN
        ALTER TABLE public.sales_orders ADD CONSTRAINT chk_sales_orders_subtotal_non_neg CHECK (subtotal >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sales_orders_discount_non_neg') THEN
        ALTER TABLE public.sales_orders ADD CONSTRAINT chk_sales_orders_discount_non_neg CHECK (discount >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sales_orders_tax_non_neg') THEN
        ALTER TABLE public.sales_orders ADD CONSTRAINT chk_sales_orders_tax_non_neg CHECK (tax >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sales_orders_total_amount_non_neg') THEN
        ALTER TABLE public.sales_orders ADD CONSTRAINT chk_sales_orders_total_amount_non_neg CHECK (total_amount >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sales_orders_amount_paid_non_neg') THEN
        ALTER TABLE public.sales_orders ADD CONSTRAINT chk_sales_orders_amount_paid_non_neg CHECK (amount_paid >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sales_orders_balance_due_non_neg') THEN
        ALTER TABLE public.sales_orders ADD CONSTRAINT chk_sales_orders_balance_due_non_neg CHECK (balance_due >= 0);
    END IF;

    -- purchase_orders
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_purchase_orders_total_amount_non_neg') THEN
        ALTER TABLE public.purchase_orders ADD CONSTRAINT chk_purchase_orders_total_amount_non_neg CHECK (total_amount >= 0);
    END IF;

    -- payments & refunds
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_payments_amount_pos') THEN
        ALTER TABLE public.payments ADD CONSTRAINT chk_payments_amount_pos CHECK (amount > 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_refunds_amount_pos') THEN
        ALTER TABLE public.refunds ADD CONSTRAINT chk_refunds_amount_pos CHECK (amount > 0);
    END IF;

    -- returns
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_returns_quantity_pos') THEN
        ALTER TABLE public.returns ADD CONSTRAINT chk_returns_quantity_pos CHECK (quantity > 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_returns_return_value_non_neg') THEN
        ALTER TABLE public.returns ADD CONSTRAINT chk_returns_return_value_non_neg CHECK (return_value >= 0);
    END IF;

    -- customers
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_customers_credit_limit_non_neg') THEN
        ALTER TABLE public.customers ADD CONSTRAINT chk_customers_credit_limit_non_neg CHECK (credit_limit >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_customers_credit_balance_non_neg') THEN
        ALTER TABLE public.customers ADD CONSTRAINT chk_customers_credit_balance_non_neg CHECK (credit_balance >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_customers_loyalty_points_non_neg') THEN
        ALTER TABLE public.customers ADD CONSTRAINT chk_customers_loyalty_points_non_neg CHECK (loyalty_points >= 0);
    END IF;

    -- cashier_shifts
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_cashier_shifts_opening_cash_non_neg') THEN
        ALTER TABLE public.cashier_shifts ADD CONSTRAINT chk_cashier_shifts_opening_cash_non_neg CHECK (opening_cash >= 0);
    END IF;
END $$;

-- 7. Unique constraints & referential integrity indexes
CREATE UNIQUE INDEX IF NOT EXISTS uq_sales_orders_business_order_number
    ON public.sales_orders (business_id, order_number)
    WHERE order_number IS NOT NULL AND order_number <> '';

CREATE UNIQUE INDEX IF NOT EXISTS uq_purchase_orders_business_order_number
    ON public.purchase_orders (business_id, order_number)
    WHERE order_number IS NOT NULL AND order_number <> '';

CREATE UNIQUE INDEX IF NOT EXISTS uq_cashier_shifts_one_open
    ON public.cashier_shifts (business_id, cashier_id)
    WHERE status = 'Open';

CREATE UNIQUE INDEX IF NOT EXISTS uq_prescriptions_business_number
    ON public.prescriptions (business_id, prescription_number)
    WHERE prescription_number IS NOT NULL AND prescription_number <> '';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_idempotency_keys_business') THEN
        ALTER TABLE public.idempotency_keys
            ADD CONSTRAINT fk_idempotency_keys_business
            FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_idempotency_keys_user') THEN
        ALTER TABLE public.idempotency_keys
            ADD CONSTRAINT fk_idempotency_keys_user
            FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;
    END IF;
END $$;

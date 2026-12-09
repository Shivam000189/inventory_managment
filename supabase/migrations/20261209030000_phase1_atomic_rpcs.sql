-- ============================================================================
-- Phase 1: Atomic SECURITY DEFINER PostgreSQL RPCs
-- Enforces SELECT ... FOR UPDATE, sorted product locking, server-side pricing,
-- FEFO batch allocation (blocking expired batches), atomic invoice_sequences,
-- idempotency, and stock_transactions ledger writes.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Private Helpers
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public._rpc_assert_active_business(p_business_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_status TEXT;
BEGIN
    IF p_business_id IS NULL THEN
        RAISE EXCEPTION 'INVALID_INPUT: business_id is required';
    END IF;

    SELECT status INTO v_status
    FROM public.businesses
    WHERE id = p_business_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: Business not found';
    END IF;

    IF v_status <> 'active' THEN
        RAISE EXCEPTION 'BUSINESS_INACTIVE: Business workspace is %', v_status;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public._rpc_next_invoice_number(
    p_business_id UUID,
    p_series TEXT DEFAULT 'POS',
    p_default_prefix TEXT DEFAULT 'INV'
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_prefix TEXT;
    v_val BIGINT;
BEGIN
    INSERT INTO public.invoice_sequences (business_id, series, current_value, prefix)
    VALUES (p_business_id, COALESCE(NULLIF(p_series, ''), 'POS'), 1, COALESCE(NULLIF(p_default_prefix, ''), 'INV'))
    ON CONFLICT (business_id, series)
    DO UPDATE SET
        current_value = public.invoice_sequences.current_value + 1,
        updated_at = NOW()
    RETURNING prefix, current_value INTO v_prefix, v_val;

    RETURN v_prefix || '-' || LPAD(v_val::TEXT, 6, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public._rpc_allocate_fefo_and_deduct(
    p_business_id UUID,
    p_product_id UUID,
    p_qty NUMERIC,
    p_actor_name TEXT,
    p_reason TEXT,
    p_reference_id TEXT DEFAULT '',
    p_tx_type TEXT DEFAULT 'stock_out'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_prod public.products%ROWTYPE;
    v_has_batches BOOLEAN := FALSE;
    v_non_expired_stock NUMERIC := 0;
    v_remaining NUMERIC := p_qty;
    v_running_stock NUMERIC;
    v_take NUMERIC;
    v_batch RECORD;
    v_allocations JSONB := '[]'::jsonb;
BEGIN
    IF p_qty IS NULL OR p_qty <= 0 THEN
        RAISE EXCEPTION 'INVALID_INPUT: Deduction quantity must be positive';
    END IF;

    SELECT * INTO v_prod
    FROM public.products
    WHERE id = p_product_id
      AND business_id = p_business_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: Product % not found in business', p_product_id;
    END IF;

    -- Lock any batches for this product in FEFO order
    PERFORM 1
    FROM public.product_batches
    WHERE business_id = p_business_id
      AND product_id = p_product_id
    FOR UPDATE;

    SELECT EXISTS (
        SELECT 1
        FROM public.product_batches
        WHERE business_id = p_business_id
          AND product_id = p_product_id
    ) INTO v_has_batches;

    v_running_stock := COALESCE(v_prod.current_stock, 0);

    IF v_running_stock < p_qty THEN
        RAISE EXCEPTION 'INSUFFICIENT_STOCK: Product "%" has % in stock, requested %', v_prod.name, v_running_stock, p_qty;
    END IF;

    IF v_has_batches THEN
        SELECT COALESCE(SUM(current_stock), 0) INTO v_non_expired_stock
        FROM public.product_batches
        WHERE business_id = p_business_id
          AND product_id = p_product_id
          AND current_stock > 0
          AND expiry_date::date >= CURRENT_DATE;

        IF v_non_expired_stock < p_qty THEN
            RAISE EXCEPTION 'INSUFFICIENT_NON_EXPIRED_STOCK: Product "%" has % non-expired batch units, requested %', v_prod.name, v_non_expired_stock, p_qty;
        END IF;

        FOR v_batch IN
            SELECT id, batch_number, expiry_date, current_stock
            FROM public.product_batches
            WHERE business_id = p_business_id
              AND product_id = p_product_id
              AND current_stock > 0
              AND expiry_date::date >= CURRENT_DATE
            ORDER BY expiry_date ASC, created_at ASC
        LOOP
            EXIT WHEN v_remaining <= 0;

            v_take := LEAST(v_remaining, v_batch.current_stock);

            UPDATE public.product_batches
            SET current_stock = current_stock - v_take,
                updated_at = NOW()
            WHERE id = v_batch.id
              AND business_id = p_business_id;

            INSERT INTO public.stock_transactions (
                business_id,
                product_id,
                type,
                quantity,
                previous_stock,
                new_stock,
                reason,
                reference_id,
                batch_number,
                expiry_date,
                created_by
            ) VALUES (
                p_business_id,
                p_product_id,
                p_tx_type,
                v_take,
                v_running_stock,
                v_running_stock - v_take,
                COALESCE(NULLIF(p_reason, ''), 'Stock Out'),
                COALESCE(p_reference_id, ''),
                v_batch.batch_number,
                v_batch.expiry_date,
                COALESCE(p_actor_name, '')
            );

            v_running_stock := v_running_stock - v_take;
            v_remaining := v_remaining - v_take;
            v_allocations := v_allocations || jsonb_build_array(
                jsonb_build_object(
                    'batchId', v_batch.id,
                    'batchNumber', v_batch.batch_number,
                    'expiryDate', v_batch.expiry_date,
                    'quantity', v_take
                )
            );
        END LOOP;
    ELSE
        INSERT INTO public.stock_transactions (
            business_id,
            product_id,
            type,
            quantity,
            previous_stock,
            new_stock,
            reason,
            reference_id,
            created_by
        ) VALUES (
            p_business_id,
            p_product_id,
            p_tx_type,
            p_qty,
            v_running_stock,
            v_running_stock - p_qty,
            COALESCE(NULLIF(p_reason, ''), 'Stock Out'),
            COALESCE(p_reference_id, ''),
            COALESCE(p_actor_name, '')
        );
        v_running_stock := v_running_stock - p_qty;
    END IF;

    UPDATE public.products
    SET current_stock = v_running_stock,
        updated_at = NOW()
    WHERE id = p_product_id
      AND business_id = p_business_id;

    RETURN jsonb_build_object(
        'productId', p_product_id,
        'previousStock', v_prod.current_stock,
        'newStock', v_running_stock,
        'allocations', v_allocations
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. rpc_pos_checkout
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_pos_checkout(
    p_business_id UUID,
    p_actor_id UUID,
    p_actor_name TEXT,
    p_items JSONB,
    p_customer_id UUID DEFAULT NULL,
    p_customer_name TEXT DEFAULT 'Walk-in Customer',
    p_discount NUMERIC DEFAULT 0,
    p_tax NUMERIC DEFAULT 0,
    p_payment_method TEXT DEFAULT 'Cash',
    p_allow_price_override BOOLEAN DEFAULT FALSE,
    p_idempotency_key TEXT DEFAULT NULL,
    p_request_fingerprint TEXT DEFAULT NULL,
    p_notes TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_existing_order public.sales_orders%ROWTYPE;
    v_item JSONB;
    v_pid UUID;
    v_qty NUMERIC;
    v_prod public.products%ROWTYPE;
    v_unit_price NUMERIC;
    v_line_total NUMERIC;
    v_subtotal NUMERIC := 0;
    v_discount NUMERIC := COALESCE(p_discount, 0);
    v_tax NUMERIC := COALESCE(p_tax, 0);
    v_total NUMERIC;
    v_invoice_no TEXT;
    v_order_id UUID := gen_random_uuid();
    v_order public.sales_orders%ROWTYPE;
    v_line_items JSONB := '[]'::jsonb;
    v_alloc_res JSONB;
    v_idem_key TEXT := NULLIF(BTRIM(COALESCE(p_idempotency_key, '')), '');
    v_fp TEXT := COALESCE(p_request_fingerprint, '');
BEGIN
    PERFORM public._rpc_assert_active_business(p_business_id);

    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'INVALID_INPUT: Cart items are required';
    END IF;

    IF v_discount < 0 OR v_tax < 0 THEN
        RAISE EXCEPTION 'INVALID_INPUT: Discount and tax must be non-negative';
    END IF;

    IF v_idem_key IS NOT NULL THEN
        SELECT * INTO v_existing_order
        FROM public.sales_orders
        WHERE business_id = p_business_id
          AND idempotency_key = v_idem_key
        FOR UPDATE;

        IF FOUND THEN
            IF v_fp <> '' AND COALESCE(v_existing_order.request_fingerprint, '') <> '' AND v_existing_order.request_fingerprint <> v_fp THEN
                RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT: Idempotency-Key reused with different payload';
            END IF;
            RETURN jsonb_build_object(
                'order', to_jsonb(v_existing_order),
                'idempotentReplay', TRUE
            );
        END IF;
    END IF;

    IF p_customer_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.customers
            WHERE id = p_customer_id AND business_id = p_business_id
        ) THEN
            RAISE EXCEPTION 'NOT_FOUND: Customer not found in business';
        END IF;
    END IF;

    -- Sorted product locking & FEFO deduction
    FOR v_item IN
        SELECT elem
        FROM jsonb_array_elements(p_items) AS elem
        ORDER BY COALESCE(elem->>'productId', elem->>'product', elem->>'id') ASC
    LOOP
        v_pid := COALESCE(v_item->>'productId', v_item->>'product', v_item->>'id')::UUID;
        v_qty := COALESCE((v_item->>'quantity')::NUMERIC, 0);

        IF v_pid IS NULL OR v_qty <= 0 THEN
            RAISE EXCEPTION 'INVALID_INPUT: Each cart item requires valid productId and positive quantity';
        END IF;

        SELECT * INTO v_prod
        FROM public.products
        WHERE id = v_pid
          AND business_id = p_business_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'NOT_FOUND: Product % not found', v_pid;
        END IF;

        IF COALESCE(v_prod.is_active, TRUE) = FALSE THEN
            RAISE EXCEPTION 'INVALID_STATE: Product "%" is inactive', v_prod.name;
        END IF;

        IF p_allow_price_override AND (v_item ? 'unitPrice') AND v_item->>'unitPrice' IS NOT NULL THEN
            v_unit_price := (v_item->>'unitPrice')::NUMERIC;
            IF v_unit_price < 0 THEN
                RAISE EXCEPTION 'INVALID_INPUT: Unit price cannot be negative';
            END IF;
        ELSE
            v_unit_price := COALESCE(v_prod.selling_price, 0);
        END IF;

        v_line_total := ROUND(v_unit_price * v_qty, 2);
        v_subtotal := v_subtotal + v_line_total;

        v_alloc_res := public._rpc_allocate_fefo_and_deduct(
            p_business_id,
            v_pid,
            v_qty,
            p_actor_name,
            'POS Sale',
            v_order_id::TEXT,
            'stock_out'
        );

        v_line_items := v_line_items || jsonb_build_array(
            jsonb_build_object(
                'productId', v_prod.id,
                'name', v_prod.name,
                'sku', v_prod.sku,
                'quantity', v_qty,
                'unitPrice', v_unit_price,
                'total', v_line_total,
                'batchAllocations', v_alloc_res->'allocations'
            )
        );
    END LOOP;

    v_total := GREATEST(0, ROUND(v_subtotal - v_discount + v_tax, 2));
    v_invoice_no := public._rpc_next_invoice_number(p_business_id, 'POS', 'INV');

    INSERT INTO public.sales_orders (
        id,
        business_id,
        order_number,
        invoice_number,
        channel,
        customer_id,
        customer_name,
        items,
        subtotal,
        discount,
        tax,
        total_amount,
        amount_paid,
        balance_due,
        payment_summary,
        payment_status,
        status,
        notes,
        cashier_id,
        cashier_name,
        created_by,
        idempotency_key,
        request_fingerprint
    ) VALUES (
        v_order_id,
        p_business_id,
        v_invoice_no,
        v_invoice_no,
        'POS',
        p_customer_id,
        COALESCE(NULLIF(p_customer_name, ''), 'Walk-in Customer'),
        v_line_items,
        ROUND(v_subtotal, 2),
        ROUND(v_discount, 2),
        ROUND(v_tax, 2),
        v_total,
        v_total,
        0,
        jsonb_build_array(jsonb_build_object('method', COALESCE(NULLIF(p_payment_method, ''), 'Cash'), 'amount', v_total)),
        'Paid',
        'Completed',
        COALESCE(p_notes, ''),
        p_actor_id,
        COALESCE(p_actor_name, ''),
        COALESCE(p_actor_name, p_actor_id::TEXT, ''),
        COALESCE(v_idem_key, ''),
        v_fp
    )
    RETURNING * INTO v_order;

    IF v_total > 0 THEN
        INSERT INTO public.payments (
            business_id,
            type,
            reference_id,
            reference_model,
            amount,
            payment_method,
            recorded_by,
            notes
        ) VALUES (
            p_business_id,
            'sale',
            v_order.id,
            'SalesOrder',
            v_total,
            COALESCE(NULLIF(p_payment_method, ''), 'Cash'),
            COALESCE(p_actor_name, ''),
            'POS Checkout ' || v_invoice_no
        );
    END IF;

    RETURN jsonb_build_object(
        'order', to_jsonb(v_order),
        'idempotentReplay', FALSE
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. rpc_inventory_operation
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_inventory_operation(
    p_business_id UUID,
    p_actor_id UUID,
    p_actor_name TEXT,
    p_product_id UUID,
    p_type TEXT,
    p_quantity NUMERIC,
    p_new_stock NUMERIC DEFAULT NULL,
    p_reason TEXT DEFAULT '',
    p_reference_id TEXT DEFAULT '',
    p_batch_number TEXT DEFAULT '',
    p_expiry_date TIMESTAMPTZ DEFAULT NULL,
    p_warehouse TEXT DEFAULT '',
    p_rack_location TEXT DEFAULT '',
    p_unit_cost NUMERIC DEFAULT NULL,
    p_idempotency_key TEXT DEFAULT NULL,
    p_request_fingerprint TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_idem public.idempotency_keys%ROWTYPE;
    v_idem_key TEXT := NULLIF(BTRIM(COALESCE(p_idempotency_key, '')), '');
    v_fp TEXT := COALESCE(p_request_fingerprint, '');
    v_op TEXT := UPPER(COALESCE(p_type, ''));
    v_prod public.products%ROWTYPE;
    v_prev NUMERIC;
    v_next NUMERIC;
    v_delta NUMERIC;
    v_tx public.stock_transactions%ROWTYPE;
    v_res JSONB;
BEGIN
    PERFORM public._rpc_assert_active_business(p_business_id);

    IF p_product_id IS NULL THEN
        RAISE EXCEPTION 'INVALID_INPUT: productId is required';
    END IF;

    IF v_idem_key IS NOT NULL THEN
        SELECT * INTO v_idem
        FROM public.idempotency_keys
        WHERE business_id = p_business_id
          AND scope = 'inventory_operation'
          AND idempotency_key = v_idem_key
        FOR UPDATE;

        IF FOUND AND v_idem.status = 'completed' THEN
            IF v_fp <> '' AND v_idem.request_fingerprint <> '' AND v_idem.request_fingerprint <> v_fp THEN
                RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT: Idempotency-Key reused with different payload';
            END IF;
            RETURN v_idem.response_body || jsonb_build_object('idempotentReplay', TRUE);
        END IF;

        IF NOT FOUND THEN
            INSERT INTO public.idempotency_keys (business_id, user_id, scope, idempotency_key, request_fingerprint, status)
            VALUES (p_business_id, p_actor_id, 'inventory_operation', v_idem_key, v_fp, 'in_progress');
        END IF;
    END IF;

    SELECT * INTO v_prod
    FROM public.products
    WHERE id = p_product_id
      AND business_id = p_business_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: Product not found';
    END IF;

    v_prev := COALESCE(v_prod.current_stock, 0);

    IF v_op IN ('OUT', 'STOCK_OUT') THEN
        IF p_quantity IS NULL OR p_quantity <= 0 THEN
            RAISE EXCEPTION 'INVALID_INPUT: Quantity must be positive for stock_out';
        END IF;
        PERFORM public._rpc_allocate_fefo_and_deduct(
            p_business_id,
            p_product_id,
            p_quantity,
            p_actor_name,
            COALESCE(NULLIF(p_reason, ''), 'stock_out'),
            COALESCE(p_reference_id, ''),
            'stock_out'
        );
        SELECT * INTO v_tx
        FROM public.stock_transactions
        WHERE business_id = p_business_id
          AND product_id = p_product_id
        ORDER BY created_at DESC
        LIMIT 1;
        SELECT current_stock INTO v_next FROM public.products WHERE id = p_product_id;

    ELSIF v_op IN ('IN', 'STOCK_IN') THEN
        IF p_quantity IS NULL OR p_quantity <= 0 THEN
            RAISE EXCEPTION 'INVALID_INPUT: Quantity must be positive for stock_in';
        END IF;
        v_next := v_prev + p_quantity;
        UPDATE public.products
        SET current_stock = v_next, updated_at = NOW()
        WHERE id = p_product_id AND business_id = p_business_id;

        IF COALESCE(NULLIF(BTRIM(p_batch_number), ''), '') <> '' AND p_expiry_date IS NOT NULL THEN
            INSERT INTO public.product_batches (
                business_id, product_id, batch_number, expiry_date,
                mrp, purchase_price, selling_price, current_stock
            ) VALUES (
                p_business_id, p_product_id, BTRIM(p_batch_number), p_expiry_date,
                COALESCE(v_prod.mrp, 0), COALESCE(p_unit_cost, v_prod.purchase_price, 0),
                COALESCE(v_prod.selling_price, 0), p_quantity
            )
            ON CONFLICT (business_id, product_id, batch_number)
            DO UPDATE SET
                current_stock = public.product_batches.current_stock + EXCLUDED.current_stock,
                updated_at = NOW();
        END IF;

        INSERT INTO public.stock_transactions (
            business_id, product_id, type, quantity, previous_stock, new_stock,
            reason, reference_id, batch_number, expiry_date, warehouse, rack_location, unit_cost, created_by
        ) VALUES (
            p_business_id, p_product_id, 'stock_in', p_quantity, v_prev, v_next,
            COALESCE(NULLIF(p_reason, ''), 'stock_in'), COALESCE(p_reference_id, ''),
            COALESCE(p_batch_number, ''), p_expiry_date, COALESCE(p_warehouse, ''),
            COALESCE(p_rack_location, ''), p_unit_cost, COALESCE(p_actor_name, '')
        )
        RETURNING * INTO v_tx;

    ELSIF v_op = 'ADJUSTMENT' THEN
        v_next := COALESCE(p_new_stock, v_prev + COALESCE(p_quantity, 0));
        IF v_next < 0 THEN
            RAISE EXCEPTION 'INSUFFICIENT_STOCK: Adjusted stock cannot be negative';
        END IF;
        v_delta := v_next - v_prev;

        UPDATE public.products
        SET current_stock = v_next, updated_at = NOW()
        WHERE id = p_product_id AND business_id = p_business_id;

        INSERT INTO public.stock_transactions (
            business_id, product_id, type, quantity, previous_stock, new_stock,
            reason, reference_id, warehouse, rack_location, created_by
        ) VALUES (
            p_business_id, p_product_id, 'adjustment', v_delta, v_prev, v_next,
            COALESCE(NULLIF(p_reason, ''), 'adjustment'), COALESCE(p_reference_id, ''),
            COALESCE(p_warehouse, ''), COALESCE(p_rack_location, ''), COALESCE(p_actor_name, '')
        )
        RETURNING * INTO v_tx;
    ELSE
        RAISE EXCEPTION 'INVALID_INPUT: Unsupported operation type "%"', p_type;
    END IF;

    v_res := jsonb_build_object(
        'transaction', to_jsonb(v_tx),
        'product', jsonb_build_object('id', p_product_id, 'current_stock', v_next),
        'idempotentReplay', FALSE
    );

    IF v_idem_key IS NOT NULL THEN
        UPDATE public.idempotency_keys
        SET status = 'completed', response_status = 200, response_body = v_res
        WHERE business_id = p_business_id AND scope = 'inventory_operation' AND idempotency_key = v_idem_key;
    END IF;

    RETURN v_res;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. rpc_sales_order_complete
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_sales_order_complete(
    p_business_id UUID,
    p_order_id UUID,
    p_actor_id UUID,
    p_actor_name TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_order public.sales_orders%ROWTYPE;
    v_item JSONB;
    v_pid UUID;
    v_qty NUMERIC;
BEGIN
    PERFORM public._rpc_assert_active_business(p_business_id);

    SELECT * INTO v_order
    FROM public.sales_orders
    WHERE id = p_order_id
      AND business_id = p_business_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: Sales order not found';
    END IF;

    IF v_order.status = 'Completed' THEN
        RETURN jsonb_build_object('order', to_jsonb(v_order), 'alreadyCompleted', TRUE);
    END IF;

    IF v_order.status = 'Cancelled' THEN
        RAISE EXCEPTION 'INVALID_STATE: Cannot complete a cancelled sales order';
    END IF;

    FOR v_item IN
        SELECT elem
        FROM jsonb_array_elements(COALESCE(v_order.items, '[]'::jsonb)) AS elem
        ORDER BY COALESCE(elem->>'productId', elem->>'product', elem->>'id') ASC
    LOOP
        v_pid := COALESCE(v_item->>'productId', v_item->>'product', v_item->>'id')::UUID;
        v_qty := COALESCE((v_item->>'quantity')::NUMERIC, 0);
        IF v_pid IS NOT NULL AND v_qty > 0 THEN
            PERFORM public._rpc_allocate_fefo_and_deduct(
                p_business_id,
                v_pid,
                v_qty,
                p_actor_name,
                'Sales Order ' || v_order.order_number,
                v_order.id::TEXT,
                'stock_out'
            );
        END IF;
    END LOOP;

    UPDATE public.sales_orders
    SET status = 'Completed',
        updated_at = NOW()
    WHERE id = p_order_id
      AND business_id = p_business_id
    RETURNING * INTO v_order;

    RETURN jsonb_build_object('order', to_jsonb(v_order), 'alreadyCompleted', FALSE);
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. rpc_sales_order_cancel
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_sales_order_cancel(
    p_business_id UUID,
    p_order_id UUID,
    p_actor_id UUID,
    p_actor_name TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_order public.sales_orders%ROWTYPE;
    v_item JSONB;
    v_pid UUID;
    v_qty NUMERIC;
    v_prod public.products%ROWTYPE;
    v_prev NUMERIC;
    v_next NUMERIC;
BEGIN
    PERFORM public._rpc_assert_active_business(p_business_id);

    SELECT * INTO v_order
    FROM public.sales_orders
    WHERE id = p_order_id
      AND business_id = p_business_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: Sales order not found';
    END IF;

    IF v_order.status = 'Cancelled' THEN
        RETURN jsonb_build_object('order', to_jsonb(v_order), 'alreadyCancelled', TRUE);
    END IF;

    IF v_order.status = 'Completed' THEN
        FOR v_item IN
            SELECT elem
            FROM jsonb_array_elements(COALESCE(v_order.items, '[]'::jsonb)) AS elem
            ORDER BY COALESCE(elem->>'productId', elem->>'product', elem->>'id') ASC
        LOOP
            v_pid := COALESCE(v_item->>'productId', v_item->>'product', v_item->>'id')::UUID;
            v_qty := COALESCE((v_item->>'quantity')::NUMERIC, 0);
            IF v_pid IS NOT NULL AND v_qty > 0 THEN
                SELECT * INTO v_prod
                FROM public.products
                WHERE id = v_pid
                  AND business_id = p_business_id
                FOR UPDATE;

                IF FOUND THEN
                    v_prev := COALESCE(v_prod.current_stock, 0);
                    v_next := v_prev + v_qty;

                    UPDATE public.products
                    SET current_stock = v_next, updated_at = NOW()
                    WHERE id = v_pid AND business_id = p_business_id;

                    INSERT INTO public.stock_transactions (
                        business_id, product_id, type, quantity, previous_stock, new_stock,
                        reason, reference_id, created_by
                    ) VALUES (
                        p_business_id, v_pid, 'stock_in', v_qty, v_prev, v_next,
                        'Cancelled Order ' || v_order.order_number, v_order.id::TEXT,
                        COALESCE(p_actor_name, '')
                    );
                END IF;
            END IF;
        END LOOP;
    END IF;

    UPDATE public.sales_orders
    SET status = 'Cancelled',
        cancelled_at = NOW(),
        updated_at = NOW()
    WHERE id = p_order_id
      AND business_id = p_business_id
    RETURNING * INTO v_order;

    RETURN jsonb_build_object('order', to_jsonb(v_order), 'alreadyCancelled', FALSE);
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. rpc_create_return
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_create_return(
    p_business_id UUID,
    p_actor_id UUID,
    p_actor_name TEXT,
    p_type TEXT,
    p_order_id UUID,
    p_product_id UUID,
    p_quantity NUMERIC,
    p_condition TEXT DEFAULT 'Sellable',
    p_inventory_action TEXT DEFAULT 'sellable',
    p_reason TEXT DEFAULT 'Other',
    p_reason_details TEXT DEFAULT '',
    p_idempotency_key TEXT DEFAULT NULL,
    p_request_fingerprint TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_type TEXT := CASE WHEN p_type = 'purchase' THEN 'purchase' ELSE 'sale' END;
    v_order_model TEXT := CASE WHEN p_type = 'purchase' THEN 'PurchaseOrder' ELSE 'SalesOrder' END;
    v_idem_key TEXT := NULLIF(BTRIM(COALESCE(p_idempotency_key, '')), '');
    v_existing_ret public.returns%ROWTYPE;
    v_so public.sales_orders%ROWTYPE;
    v_po public.purchase_orders%ROWTYPE;
    v_order_items JSONB;
    v_order_number TEXT := '';
    v_customer_id UUID := NULL;
    v_customer_name TEXT := '';
    v_sold_qty NUMERIC := 0;
    v_unit_price NUMERIC := 0;
    v_already_returned NUMERIC := 0;
    v_prod public.products%ROWTYPE;
    v_prev NUMERIC;
    v_next NUMERIC;
    v_tx_type TEXT;
    v_action TEXT := COALESCE(NULLIF(p_inventory_action, ''), 'sellable');
    v_condition TEXT := COALESCE(NULLIF(p_condition, ''), 'Sellable');
    v_return_val NUMERIC;
    v_ret public.returns%ROWTYPE;
    v_ns_stock JSONB;
    v_bucket_key TEXT;
BEGIN
    PERFORM public._rpc_assert_active_business(p_business_id);

    IF p_order_id IS NULL OR p_product_id IS NULL OR p_quantity IS NULL OR p_quantity <= 0 THEN
        RAISE EXCEPTION 'INVALID_INPUT: orderId, productId, and positive quantity are required';
    END IF;

    IF v_idem_key IS NOT NULL THEN
        SELECT * INTO v_existing_ret
        FROM public.returns
        WHERE business_id = p_business_id
          AND idempotency_key = v_idem_key
        FOR UPDATE;

        IF FOUND THEN
            RETURN jsonb_build_object(
                'returnRecord', to_jsonb(v_existing_ret),
                'idempotentReplay', TRUE
            );
        END IF;
    END IF;

    IF v_type = 'sale' THEN
        SELECT * INTO v_so
        FROM public.sales_orders
        WHERE id = p_order_id AND business_id = p_business_id
        FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'NOT_FOUND: Sales order not found';
        END IF;
        IF v_so.status = 'Cancelled' THEN
            RAISE EXCEPTION 'INVALID_STATE: Cannot return items from a cancelled order';
        END IF;
        v_order_items := COALESCE(v_so.items, '[]'::jsonb);
        v_order_number := v_so.order_number;
        v_customer_id := v_so.customer_id;
        v_customer_name := v_so.customer_name;
    ELSE
        SELECT * INTO v_po
        FROM public.purchase_orders
        WHERE id = p_order_id AND business_id = p_business_id
        FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'NOT_FOUND: Purchase order not found';
        END IF;
        IF v_po.status = 'Cancelled' THEN
            RAISE EXCEPTION 'INVALID_STATE: Cannot return items from a cancelled purchase order';
        END IF;
        v_order_items := COALESCE(v_po.items, '[]'::jsonb);
        v_order_number := v_po.order_number;
    END IF;

    SELECT
        COALESCE(SUM(COALESCE((elem->>'receivedQuantity')::NUMERIC, (elem->>'quantity')::NUMERIC, 0)), 0),
        COALESCE(MAX(COALESCE((elem->>'unitPrice')::NUMERIC, (elem->>'unitCost')::NUMERIC, 0)), 0)
    INTO v_sold_qty, v_unit_price
    FROM jsonb_array_elements(v_order_items) AS elem
    WHERE COALESCE(elem->>'productId', elem->>'product', elem->>'id') = p_product_id::TEXT;

    IF v_sold_qty <= 0 THEN
        RAISE EXCEPTION 'INVALID_INPUT: Product % is not part of order %', p_product_id, p_order_id;
    END IF;

    SELECT COALESCE(SUM(quantity), 0) INTO v_already_returned
    FROM public.returns
    WHERE business_id = p_business_id
      AND order_id = p_order_id
      AND product_id = p_product_id
      AND status <> 'Cancelled';

    IF v_already_returned + p_quantity > v_sold_qty THEN
        RAISE EXCEPTION 'OVER_RETURN: Return quantity (%) exceeds remaining returnable quantity (%)', p_quantity, (v_sold_qty - v_already_returned);
    END IF;

    SELECT * INTO v_prod
    FROM public.products
    WHERE id = p_product_id AND business_id = p_business_id
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: Product not found';
    END IF;

    IF v_unit_price <= 0 THEN
        v_unit_price := COALESCE(v_prod.selling_price, 0);
    END IF;
    v_return_val := ROUND(p_quantity * v_unit_price, 2);
    v_prev := COALESCE(v_prod.current_stock, 0);

    IF v_type = 'purchase' THEN
        IF v_prev < p_quantity THEN
            RAISE EXCEPTION 'INSUFFICIENT_STOCK: Product "%" has % in stock, cannot return %', v_prod.name, v_prev, p_quantity;
        END IF;
        v_next := v_prev - p_quantity;
        v_tx_type := 'purchase_return';
        UPDATE public.products
        SET current_stock = v_next, updated_at = NOW()
        WHERE id = p_product_id AND business_id = p_business_id;
    ELSIF v_action = 'sellable' AND v_condition = 'Sellable' THEN
        v_next := v_prev + p_quantity;
        v_tx_type := 'sales_return';
        UPDATE public.products
        SET current_stock = v_next, updated_at = NOW()
        WHERE id = p_product_id AND business_id = p_business_id;
    ELSE
        v_next := v_prev;
        v_tx_type := 'non_sellable_return';
        v_bucket_key := CASE
            WHEN v_action IN ('damaged', 'defective', 'openedUsed', 'other') THEN v_action
            ELSE 'other'
        END;
        v_ns_stock := COALESCE(v_prod.non_sellable_stock, '{"damaged":0,"defective":0,"openedUsed":0,"other":0}'::jsonb);
        v_ns_stock := jsonb_set(
            v_ns_stock,
            ARRAY[v_bucket_key],
            to_jsonb(COALESCE((v_ns_stock->>v_bucket_key)::NUMERIC, 0) + p_quantity)
        );
        UPDATE public.products
        SET non_sellable_stock = v_ns_stock, updated_at = NOW()
        WHERE id = p_product_id AND business_id = p_business_id;
    END IF;

    INSERT INTO public.returns (
        business_id, type, order_id, order_model, product_id,
        product_name, product_sku, order_number, customer_id, customer_name,
        quantity, reason, reason_details, condition,
        sold_quantity, unit_selling_price, return_value,
        refund_required, remaining_refund,
        refund_status, inventory_action, status, processed_by, completed_at, idempotency_key
    ) VALUES (
        p_business_id, v_type, p_order_id, v_order_model, p_product_id,
        v_prod.name, v_prod.sku, v_order_number, v_customer_id, v_customer_name,
        p_quantity, COALESCE(NULLIF(p_reason, ''), 'Other'), COALESCE(p_reason_details, ''), v_condition,
        v_sold_qty, v_unit_price, v_return_val,
        CASE WHEN v_type = 'sale' THEN v_return_val ELSE 0 END,
        CASE WHEN v_type = 'sale' THEN v_return_val ELSE 0 END,
        CASE WHEN v_type = 'sale' AND v_return_val > 0 THEN 'Pending' ELSE 'Not Required' END,
        v_action, 'Completed', COALESCE(p_actor_name, ''), NOW(), COALESCE(v_idem_key, '')
    )
    RETURNING * INTO v_ret;

    INSERT INTO public.stock_transactions (
        business_id, product_id, type, quantity, previous_stock, new_stock,
        stock_bucket, reason, reference_id, created_by
    ) VALUES (
        p_business_id, p_product_id, v_tx_type, p_quantity, v_prev, v_next,
        CASE WHEN v_tx_type = 'non_sellable_return' THEN v_bucket_key ELSE '' END,
        COALESCE(NULLIF(p_reason, ''), 'Return'), v_ret.id::TEXT, COALESCE(p_actor_name, '')
    );

    IF v_type = 'sale' THEN
        UPDATE public.sales_orders
        SET returned_value = COALESCE(returned_value, 0) + v_return_val,
            updated_at = NOW()
        WHERE id = p_order_id AND business_id = p_business_id;
    END IF;

    RETURN jsonb_build_object(
        'returnRecord', to_jsonb(v_ret),
        'idempotentReplay', FALSE
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. rpc_create_refund
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_create_refund(
    p_business_id UUID,
    p_return_id UUID,
    p_actor_id UUID,
    p_actor_name TEXT,
    p_amount NUMERIC,
    p_method TEXT DEFAULT 'Cash',
    p_notes TEXT DEFAULT '',
    p_transaction_reference TEXT DEFAULT '',
    p_idempotency_key TEXT DEFAULT NULL,
    p_request_fingerprint TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_idem public.idempotency_keys%ROWTYPE;
    v_idem_key TEXT := NULLIF(BTRIM(COALESCE(p_idempotency_key, '')), '');
    v_fp TEXT := COALESCE(p_request_fingerprint, '');
    v_ret public.returns%ROWTYPE;
    v_refund public.refunds%ROWTYPE;
    v_new_refunded NUMERIC;
    v_remaining NUMERIC;
    v_status TEXT;
    v_res JSONB;
BEGIN
    PERFORM public._rpc_assert_active_business(p_business_id);

    IF p_return_id IS NULL OR p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'INVALID_INPUT: returnId and positive amount are required';
    END IF;

    IF v_idem_key IS NOT NULL THEN
        SELECT * INTO v_idem
        FROM public.idempotency_keys
        WHERE business_id = p_business_id
          AND scope = 'create_refund'
          AND idempotency_key = v_idem_key
        FOR UPDATE;

        IF FOUND AND v_idem.status = 'completed' THEN
            IF v_fp <> '' AND v_idem.request_fingerprint <> '' AND v_idem.request_fingerprint <> v_fp THEN
                RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT: Idempotency-Key reused with different payload';
            END IF;
            RETURN v_idem.response_body || jsonb_build_object('idempotentReplay', TRUE);
        END IF;

        IF NOT FOUND THEN
            INSERT INTO public.idempotency_keys (business_id, user_id, scope, idempotency_key, request_fingerprint, status)
            VALUES (p_business_id, p_actor_id, 'create_refund', v_idem_key, v_fp, 'in_progress');
        END IF;
    END IF;

    SELECT * INTO v_ret
    FROM public.returns
    WHERE id = p_return_id AND business_id = p_business_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: Return record not found';
    END IF;

    IF v_ret.status = 'Cancelled' THEN
        RAISE EXCEPTION 'INVALID_STATE: Cannot refund a cancelled return';
    END IF;

    IF COALESCE(v_ret.refund_amount, 0) + p_amount > COALESCE(v_ret.return_value, 0) THEN
        RAISE EXCEPTION 'OVER_REFUND: Refund amount (%) exceeds remaining refundable amount (%)', p_amount, (COALESCE(v_ret.return_value, 0) - COALESCE(v_ret.refund_amount, 0));
    END IF;

    INSERT INTO public.refunds (
        business_id, return_id, order_id, customer_id, customer_name,
        amount, method, resolved_method, status, transaction_reference, notes,
        processed_by, processed_at
    ) VALUES (
        p_business_id, v_ret.id, v_ret.order_id, v_ret.customer_id, v_ret.customer_name,
        ROUND(p_amount, 2), COALESCE(NULLIF(p_method, ''), 'Cash'), COALESCE(NULLIF(p_method, ''), 'Cash'),
        'Refunded', COALESCE(p_transaction_reference, ''), COALESCE(p_notes, ''),
        COALESCE(p_actor_name, ''), NOW()
    )
    RETURNING * INTO v_refund;

    v_new_refunded := ROUND(COALESCE(v_ret.refund_amount, 0) + p_amount, 2);
    v_remaining := GREATEST(0, ROUND(COALESCE(v_ret.return_value, 0) - v_new_refunded, 2));
    v_status := CASE WHEN v_remaining <= 0 THEN 'Refunded' ELSE 'Partially Refunded' END;

    UPDATE public.returns
    SET refund_amount = v_new_refunded,
        remaining_refund = v_remaining,
        refund_status = v_status,
        refund_method = COALESCE(NULLIF(p_method, ''), 'Cash'),
        updated_at = NOW()
    WHERE id = v_ret.id AND business_id = p_business_id
    RETURNING * INTO v_ret;

    IF v_ret.order_model = 'SalesOrder' THEN
        UPDATE public.sales_orders
        SET refunded_amount = COALESCE(refunded_amount, 0) + ROUND(p_amount, 2),
            updated_at = NOW()
        WHERE id = v_ret.order_id AND business_id = p_business_id;
    END IF;

    v_res := jsonb_build_object(
        'refund', to_jsonb(v_refund),
        'returnRecord', to_jsonb(v_ret),
        'idempotentReplay', FALSE
    );

    IF v_idem_key IS NOT NULL THEN
        UPDATE public.idempotency_keys
        SET status = 'completed', response_status = 200, response_body = v_res
        WHERE business_id = p_business_id AND scope = 'create_refund' AND idempotency_key = v_idem_key;
    END IF;

    RETURN v_res;
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. rpc_receive_purchase_order
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_receive_purchase_order(
    p_business_id UUID,
    p_purchase_order_id UUID,
    p_actor_id UUID,
    p_actor_name TEXT,
    p_items JSONB,
    p_partial BOOLEAN DEFAULT FALSE,
    p_notes TEXT DEFAULT '',
    p_idempotency_key TEXT DEFAULT NULL,
    p_request_fingerprint TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_idem public.idempotency_keys%ROWTYPE;
    v_idem_key TEXT := NULLIF(BTRIM(COALESCE(p_idempotency_key, '')), '');
    v_fp TEXT := COALESCE(p_request_fingerprint, '');
    v_po public.purchase_orders%ROWTYPE;
    v_item JSONB;
    v_pid UUID;
    v_qty NUMERIC;
    v_prod public.products%ROWTYPE;
    v_prev NUMERIC;
    v_next NUMERIC;
    v_rec public.receivings%ROWTYPE;
    v_next_po_status TEXT;
    v_res JSONB;
BEGIN
    PERFORM public._rpc_assert_active_business(p_business_id);

    IF p_purchase_order_id IS NULL OR p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'INVALID_INPUT: purchaseOrderId and items are required';
    END IF;

    IF v_idem_key IS NOT NULL THEN
        SELECT * INTO v_idem
        FROM public.idempotency_keys
        WHERE business_id = p_business_id
          AND scope = 'receive_po'
          AND idempotency_key = v_idem_key
        FOR UPDATE;

        IF FOUND AND v_idem.status = 'completed' THEN
            IF v_fp <> '' AND v_idem.request_fingerprint <> '' AND v_idem.request_fingerprint <> v_fp THEN
                RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT: Idempotency-Key reused with different payload';
            END IF;
            RETURN v_idem.response_body || jsonb_build_object('idempotentReplay', TRUE);
        END IF;

        IF NOT FOUND THEN
            INSERT INTO public.idempotency_keys (business_id, user_id, scope, idempotency_key, request_fingerprint, status)
            VALUES (p_business_id, p_actor_id, 'receive_po', v_idem_key, v_fp, 'in_progress');
        END IF;
    END IF;

    SELECT * INTO v_po
    FROM public.purchase_orders
    WHERE id = p_purchase_order_id AND business_id = p_business_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: Purchase order not found';
    END IF;

    IF v_po.status IN ('Cancelled', 'Received') THEN
        RAISE EXCEPTION 'INVALID_STATE: Purchase order is already %', v_po.status;
    END IF;

    FOR v_item IN
        SELECT elem
        FROM jsonb_array_elements(p_items) AS elem
        ORDER BY COALESCE(elem->>'productId', elem->>'product', elem->>'id') ASC
    LOOP
        v_pid := COALESCE(v_item->>'productId', v_item->>'product', v_item->>'id')::UUID;
        v_qty := COALESCE((v_item->>'receivedQuantity')::NUMERIC, (v_item->>'quantity')::NUMERIC, 0);
        IF v_pid IS NULL OR v_qty <= 0 THEN
            CONTINUE;
        END IF;

        SELECT * INTO v_prod
        FROM public.products
        WHERE id = v_pid AND business_id = p_business_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'NOT_FOUND: Product % not found in business', v_pid;
        END IF;

        v_prev := COALESCE(v_prod.current_stock, 0);
        v_next := v_prev + v_qty;

        UPDATE public.products
        SET current_stock = v_next, updated_at = NOW()
        WHERE id = v_pid AND business_id = p_business_id;

        INSERT INTO public.stock_transactions (
            business_id, product_id, type, quantity, previous_stock, new_stock,
            reason, reference_id, batch_number, expiry_date, unit_cost, created_by
        ) VALUES (
            p_business_id, v_pid, 'stock_in', v_qty, v_prev, v_next,
            'GRN Receiving (' || v_po.order_number || ')', v_po.id::TEXT,
            COALESCE(v_item->>'batchNumber', ''),
            NULLIF(v_item->>'expiryDate', '')::TIMESTAMPTZ,
            (v_item->>'unitCost')::NUMERIC,
            COALESCE(p_actor_name, '')
        );

        IF COALESCE(NULLIF(BTRIM(v_item->>'batchNumber'), ''), '') <> '' AND NULLIF(v_item->>'expiryDate', '') IS NOT NULL THEN
            INSERT INTO public.product_batches (
                business_id, product_id, batch_number, manufacturing_date, expiry_date,
                mrp, purchase_price, selling_price, current_stock, supplier_id
            ) VALUES (
                p_business_id,
                v_pid,
                BTRIM(v_item->>'batchNumber'),
                NULLIF(v_item->>'manufacturingDate', '')::TIMESTAMPTZ,
                (v_item->>'expiryDate')::TIMESTAMPTZ,
                COALESCE((v_item->>'mrp')::NUMERIC, v_prod.mrp, 0),
                COALESCE((v_item->>'unitCost')::NUMERIC, v_prod.purchase_price, 0),
                COALESCE(v_prod.selling_price, 0),
                v_qty,
                v_po.supplier_id
            )
            ON CONFLICT (business_id, product_id, batch_number)
            DO UPDATE SET
                current_stock = public.product_batches.current_stock + EXCLUDED.current_stock,
                updated_at = NOW();
        END IF;
    END LOOP;

    INSERT INTO public.receivings (
        business_id, purchase_order_id, supplier_id, items, received_by, notes
    ) VALUES (
        p_business_id, v_po.id, v_po.supplier_id, p_items, COALESCE(p_actor_name, ''), COALESCE(p_notes, '')
    )
    RETURNING * INTO v_rec;

    v_next_po_status := CASE WHEN COALESCE(p_partial, FALSE) THEN 'Partially Received' ELSE 'Received' END;

    UPDATE public.purchase_orders
    SET status = v_next_po_status, updated_at = NOW()
    WHERE id = v_po.id AND business_id = p_business_id
    RETURNING * INTO v_po;

    v_res := jsonb_build_object(
        'receiving', to_jsonb(v_rec),
        'purchaseOrder', to_jsonb(v_po),
        'idempotentReplay', FALSE
    );

    IF v_idem_key IS NOT NULL THEN
        UPDATE public.idempotency_keys
        SET status = 'completed', response_status = 200, response_body = v_res
        WHERE business_id = p_business_id AND scope = 'receive_po' AND idempotency_key = v_idem_key;
    END IF;

    RETURN v_res;
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. rpc_create_batch
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_create_batch(
    p_business_id UUID,
    p_actor_id UUID,
    p_actor_name TEXT,
    p_product_id UUID,
    p_batch_number TEXT,
    p_expiry_date TIMESTAMPTZ,
    p_quantity NUMERIC,
    p_manufacturing_date TIMESTAMPTZ DEFAULT NULL,
    p_mrp NUMERIC DEFAULT 0,
    p_purchase_price NUMERIC DEFAULT 0,
    p_selling_price NUMERIC DEFAULT 0,
    p_supplier_id UUID DEFAULT NULL,
    p_notes TEXT DEFAULT '',
    p_idempotency_key TEXT DEFAULT NULL,
    p_request_fingerprint TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_idem public.idempotency_keys%ROWTYPE;
    v_idem_key TEXT := NULLIF(BTRIM(COALESCE(p_idempotency_key, '')), '');
    v_fp TEXT := COALESCE(p_request_fingerprint, '');
    v_prod public.products%ROWTYPE;
    v_batch public.product_batches%ROWTYPE;
    v_prev NUMERIC;
    v_next NUMERIC;
    v_res JSONB;
BEGIN
    PERFORM public._rpc_assert_active_business(p_business_id);

    IF p_product_id IS NULL OR NULLIF(BTRIM(COALESCE(p_batch_number, '')), '') IS NULL OR p_expiry_date IS NULL OR p_quantity IS NULL OR p_quantity <= 0 THEN
        RAISE EXCEPTION 'INVALID_INPUT: productId, batchNumber, expiryDate, and positive quantity are required';
    END IF;

    IF COALESCE(p_mrp, 0) < 0 OR COALESCE(p_purchase_price, 0) < 0 OR COALESCE(p_selling_price, 0) < 0 THEN
        RAISE EXCEPTION 'INVALID_INPUT: Prices cannot be negative';
    END IF;

    IF v_idem_key IS NOT NULL THEN
        SELECT * INTO v_idem
        FROM public.idempotency_keys
        WHERE business_id = p_business_id
          AND scope = 'create_batch'
          AND idempotency_key = v_idem_key
        FOR UPDATE;

        IF FOUND AND v_idem.status = 'completed' THEN
            IF v_fp <> '' AND v_idem.request_fingerprint <> '' AND v_idem.request_fingerprint <> v_fp THEN
                RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT: Idempotency-Key reused with different payload';
            END IF;
            RETURN v_idem.response_body || jsonb_build_object('idempotentReplay', TRUE);
        END IF;

        IF NOT FOUND THEN
            INSERT INTO public.idempotency_keys (business_id, user_id, scope, idempotency_key, request_fingerprint, status)
            VALUES (p_business_id, p_actor_id, 'create_batch', v_idem_key, v_fp, 'in_progress');
        END IF;
    END IF;

    IF p_supplier_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.suppliers
            WHERE id = p_supplier_id AND business_id = p_business_id
        ) THEN
            RAISE EXCEPTION 'NOT_FOUND: Supplier not found in business';
        END IF;
    END IF;

    SELECT * INTO v_prod
    FROM public.products
    WHERE id = p_product_id AND business_id = p_business_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: Product not found';
    END IF;

    BEGIN
        INSERT INTO public.product_batches (
            business_id, product_id, batch_number, manufacturing_date, expiry_date,
            mrp, purchase_price, selling_price, current_stock, supplier_id, notes
        ) VALUES (
            p_business_id, p_product_id, BTRIM(p_batch_number), p_manufacturing_date, p_expiry_date,
            COALESCE(p_mrp, v_prod.mrp, 0), COALESCE(p_purchase_price, v_prod.purchase_price, 0),
            COALESCE(p_selling_price, v_prod.selling_price, 0), p_quantity, p_supplier_id, COALESCE(p_notes, '')
        )
        RETURNING * INTO v_batch;
    EXCEPTION WHEN unique_violation THEN
        RAISE EXCEPTION 'DUPLICATE_BATCH: Batch "%" already exists for this product', p_batch_number;
    END;

    v_prev := COALESCE(v_prod.current_stock, 0);
    v_next := v_prev + p_quantity;

    UPDATE public.products
    SET current_stock = v_next, updated_at = NOW()
    WHERE id = p_product_id AND business_id = p_business_id;

    INSERT INTO public.stock_transactions (
        business_id, product_id, type, quantity, previous_stock, new_stock,
        reason, reference_id, batch_number, expiry_date, unit_cost, created_by
    ) VALUES (
        p_business_id, p_product_id, 'stock_in', p_quantity, v_prev, v_next,
        'Batch Created (' || BTRIM(p_batch_number) || ')', v_batch.id::TEXT,
        BTRIM(p_batch_number), p_expiry_date, COALESCE(p_purchase_price, v_prod.purchase_price),
        COALESCE(p_actor_name, '')
    );

    v_res := jsonb_build_object(
        'batch', to_jsonb(v_batch),
        'product', jsonb_build_object('id', p_product_id, 'current_stock', v_next),
        'idempotentReplay', FALSE
    );

    IF v_idem_key IS NOT NULL THEN
        UPDATE public.idempotency_keys
        SET status = 'completed', response_status = 200, response_body = v_res
        WHERE business_id = p_business_id AND scope = 'create_batch' AND idempotency_key = v_idem_key;
    END IF;

    RETURN v_res;
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. rpc_dispose_batch
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_dispose_batch(
    p_business_id UUID,
    p_batch_id UUID,
    p_actor_id UUID,
    p_actor_name TEXT,
    p_quantity NUMERIC,
    p_reason TEXT DEFAULT 'Batch Disposal',
    p_idempotency_key TEXT DEFAULT NULL,
    p_request_fingerprint TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_idem public.idempotency_keys%ROWTYPE;
    v_idem_key TEXT := NULLIF(BTRIM(COALESCE(p_idempotency_key, '')), '');
    v_fp TEXT := COALESCE(p_request_fingerprint, '');
    v_batch public.product_batches%ROWTYPE;
    v_prod public.products%ROWTYPE;
    v_prev NUMERIC;
    v_next NUMERIC;
    v_res JSONB;
BEGIN
    PERFORM public._rpc_assert_active_business(p_business_id);

    IF p_batch_id IS NULL OR p_quantity IS NULL OR p_quantity <= 0 THEN
        RAISE EXCEPTION 'INVALID_INPUT: batchId and positive quantity are required';
    END IF;

    IF v_idem_key IS NOT NULL THEN
        SELECT * INTO v_idem
        FROM public.idempotency_keys
        WHERE business_id = p_business_id
          AND scope = 'dispose_batch'
          AND idempotency_key = v_idem_key
        FOR UPDATE;

        IF FOUND AND v_idem.status = 'completed' THEN
            IF v_fp <> '' AND v_idem.request_fingerprint <> '' AND v_idem.request_fingerprint <> v_fp THEN
                RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT: Idempotency-Key reused with different payload';
            END IF;
            RETURN v_idem.response_body || jsonb_build_object('idempotentReplay', TRUE);
        END IF;

        IF NOT FOUND THEN
            INSERT INTO public.idempotency_keys (business_id, user_id, scope, idempotency_key, request_fingerprint, status)
            VALUES (p_business_id, p_actor_id, 'dispose_batch', v_idem_key, v_fp, 'in_progress');
        END IF;
    END IF;

    SELECT * INTO v_batch
    FROM public.product_batches
    WHERE id = p_batch_id AND business_id = p_business_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: Batch not found';
    END IF;

    IF COALESCE(v_batch.current_stock, 0) < p_quantity THEN
        RAISE EXCEPTION 'INSUFFICIENT_BATCH_STOCK: Batch "%" has % units, requested %', v_batch.batch_number, v_batch.current_stock, p_quantity;
    END IF;

    SELECT * INTO v_prod
    FROM public.products
    WHERE id = v_batch.product_id AND business_id = p_business_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: Product not found';
    END IF;

    v_prev := COALESCE(v_prod.current_stock, 0);
    IF v_prev < p_quantity THEN
        RAISE EXCEPTION 'INSUFFICIENT_STOCK: Product "%" has % units, requested %', v_prod.name, v_prev, p_quantity;
    END IF;
    v_next := v_prev - p_quantity;

    UPDATE public.product_batches
    SET current_stock = current_stock - p_quantity, updated_at = NOW()
    WHERE id = v_batch.id AND business_id = p_business_id
    RETURNING * INTO v_batch;

    UPDATE public.products
    SET current_stock = v_next, updated_at = NOW()
    WHERE id = v_prod.id AND business_id = p_business_id;

    INSERT INTO public.stock_transactions (
        business_id, product_id, type, quantity, previous_stock, new_stock,
        reason, reference_id, batch_number, expiry_date, created_by
    ) VALUES (
        p_business_id, v_prod.id, 'stock_out', p_quantity, v_prev, v_next,
        COALESCE(NULLIF(p_reason, ''), 'Batch Disposal'), v_batch.id::TEXT,
        v_batch.batch_number, v_batch.expiry_date, COALESCE(p_actor_name, '')
    );

    v_res := jsonb_build_object(
        'batch', to_jsonb(v_batch),
        'product', jsonb_build_object('id', v_prod.id, 'current_stock', v_next),
        'idempotentReplay', FALSE
    );

    IF v_idem_key IS NOT NULL THEN
        UPDATE public.idempotency_keys
        SET status = 'completed', response_status = 200, response_body = v_res
        WHERE business_id = p_business_id AND scope = 'dispose_batch' AND idempotency_key = v_idem_key;
    END IF;

    RETURN v_res;
END;
$$;

-- ----------------------------------------------------------------------------
-- Lock down EXECUTE permissions: service_role ONLY
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public._rpc_assert_active_business(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._rpc_assert_active_business(UUID) TO service_role;

REVOKE ALL ON FUNCTION public._rpc_next_invoice_number(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._rpc_next_invoice_number(UUID, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public._rpc_allocate_fefo_and_deduct(UUID, UUID, NUMERIC, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._rpc_allocate_fefo_and_deduct(UUID, UUID, NUMERIC, TEXT, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_pos_checkout(UUID, UUID, TEXT, JSONB, UUID, TEXT, NUMERIC, NUMERIC, TEXT, BOOLEAN, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_pos_checkout(UUID, UUID, TEXT, JSONB, UUID, TEXT, NUMERIC, NUMERIC, TEXT, BOOLEAN, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_inventory_operation(UUID, UUID, TEXT, UUID, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, TIMESTAMPTZ, TEXT, TEXT, NUMERIC, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_inventory_operation(UUID, UUID, TEXT, UUID, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, TIMESTAMPTZ, TEXT, TEXT, NUMERIC, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_sales_order_complete(UUID, UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_sales_order_complete(UUID, UUID, UUID, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_sales_order_cancel(UUID, UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_sales_order_cancel(UUID, UUID, UUID, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_create_return(UUID, UUID, TEXT, TEXT, UUID, UUID, NUMERIC, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_create_return(UUID, UUID, TEXT, TEXT, UUID, UUID, NUMERIC, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_create_refund(UUID, UUID, UUID, TEXT, NUMERIC, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_create_refund(UUID, UUID, UUID, TEXT, NUMERIC, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_receive_purchase_order(UUID, UUID, UUID, TEXT, JSONB, BOOLEAN, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_receive_purchase_order(UUID, UUID, UUID, TEXT, JSONB, BOOLEAN, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_create_batch(UUID, UUID, TEXT, UUID, TEXT, TIMESTAMPTZ, NUMERIC, TIMESTAMPTZ, NUMERIC, NUMERIC, NUMERIC, UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_create_batch(UUID, UUID, TEXT, UUID, TEXT, TIMESTAMPTZ, NUMERIC, TIMESTAMPTZ, NUMERIC, NUMERIC, NUMERIC, UUID, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_dispose_batch(UUID, UUID, UUID, TEXT, NUMERIC, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_dispose_batch(UUID, UUID, UUID, TEXT, NUMERIC, TEXT, TEXT, TEXT) TO service_role;

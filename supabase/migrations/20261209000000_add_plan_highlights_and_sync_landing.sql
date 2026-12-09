-- ============================================================================
-- Add Landing Page highlights to subscription_plans and align default 3 tiers
-- ============================================================================

ALTER TABLE subscription_plans
  ADD COLUMN IF NOT EXISTS highlights TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Safely align unmodified legacy seeded plans (starter 999 / pro 2499 / enterprise 5999)
DO $$
DECLARE
  pro_subs INT;
BEGIN
  SELECT COUNT(*)::int INTO pro_subs
  FROM subscription_plans p
  JOIN business_subscriptions bs ON bs.plan_id = p.id
  WHERE p.slug = 'pro' AND p.monthly_price = 2499;

  IF pro_subs = 0 THEN
    UPDATE subscription_plans
    SET name = 'Starter',
        description = 'Ideal for small businesses and single-warehouse teams.',
        monthly_price = 299,
        yearly_price = 2990,
        max_users = 3,
        max_products = 2500,
        highlights = ARRAY[
          'Up to 2,500 active SKUs',
          '1 warehouse location',
          'Barcode & QR scanning',
          'Shopify & WooCommerce sync',
          'Low-stock email alerts'
        ],
        is_popular = FALSE,
        updated_at = NOW()
    WHERE slug = 'starter' AND monthly_price = 999;

    UPDATE subscription_plans
    SET name = 'Growth',
        slug = 'growth',
        description = 'Complete automation for growing multi-channel businesses.',
        monthly_price = 349,
        yearly_price = 3490,
        max_users = 15,
        max_products = 25000,
        highlights = ARRAY[
          'Up to 25,000 active SKUs',
          'Up to 5 warehouse locations',
          'Automated purchase orders',
          'AI demand forecasting',
          'Batch / Lot tracking',
          'Priority support'
        ],
        is_popular = TRUE,
        updated_at = NOW()
    WHERE slug = 'pro' AND monthly_price = 2499;

    UPDATE subscription_plans
    SET name = 'Enterprise',
        description = 'Advanced inventory control for large-scale businesses.',
        monthly_price = 399,
        yearly_price = 3990,
        max_users = 100,
        max_products = 100000,
        highlights = ARRAY[
          'Unlimited SKUs',
          'Unlimited warehouses',
          'Custom ERP integrations',
          'RFID hardware integration',
          'Custom SLA',
          'Dedicated account manager'
        ],
        is_popular = FALSE,
        updated_at = NOW()
    WHERE slug = 'enterprise' AND monthly_price = 5999;
  END IF;
END $$;

-- Ensure the 3 core Landing Page plans exist if missing
INSERT INTO subscription_plans
  (name, slug, description, monthly_price, yearly_price, currency, max_users, max_products, features, highlights, is_popular, is_active)
VALUES
  (
    'Starter',
    'starter',
    'Ideal for small businesses and single-warehouse teams.',
    299,
    2990,
    'INR',
    3,
    2500,
    ARRAY['dashboard', 'products', 'inventory', 'pos', 'sales', 'customers', 'settings'],
    ARRAY[
      'Up to 2,500 active SKUs',
      '1 warehouse location',
      'Barcode & QR scanning',
      'Shopify & WooCommerce sync',
      'Low-stock email alerts'
    ],
    FALSE,
    TRUE
  ),
  (
    'Growth',
    'growth',
    'Complete automation for growing multi-channel businesses.',
    349,
    3490,
    'INR',
    15,
    25000,
    ARRAY['dashboard', 'products', 'inventory', 'pos', 'sales', 'returns', 'customers', 'payments', 'purchases', 'receiving', 'suppliers', 'reports', 'team', 'settings', 'bulkImport'],
    ARRAY[
      'Up to 25,000 active SKUs',
      'Up to 5 warehouse locations',
      'Automated purchase orders',
      'AI demand forecasting',
      'Batch / Lot tracking',
      'Priority support'
    ],
    TRUE,
    TRUE
  ),
  (
    'Enterprise',
    'enterprise',
    'Advanced inventory control for large-scale businesses.',
    399,
    3990,
    'INR',
    100,
    100000,
    ARRAY[
      'dashboard', 'products', 'inventory', 'pos', 'sales', 'returns', 'customers', 'payments',
      'purchases', 'receiving', 'suppliers', 'reports', 'team', 'settings',
      'batches', 'expiry', 'prescriptions', 'bulkImport'
    ],
    ARRAY[
      'Unlimited SKUs',
      'Unlimited warehouses',
      'Custom ERP integrations',
      'RFID hardware integration',
      'Custom SLA',
      'Dedicated account manager'
    ],
    FALSE,
    TRUE
  )
ON CONFLICT (slug) DO NOTHING;

-- Backfill empty highlights for core slugs without overwriting custom edits
UPDATE subscription_plans
SET highlights = ARRAY[
  'Up to 2,500 active SKUs',
  '1 warehouse location',
  'Barcode & QR scanning',
  'Shopify & WooCommerce sync',
  'Low-stock email alerts'
]
WHERE slug = 'starter' AND (highlights IS NULL OR cardinality(highlights) = 0);

UPDATE subscription_plans
SET highlights = ARRAY[
  'Up to 25,000 active SKUs',
  'Up to 5 warehouse locations',
  'Automated purchase orders',
  'AI demand forecasting',
  'Batch / Lot tracking',
  'Priority support'
]
WHERE slug = 'growth' AND (highlights IS NULL OR cardinality(highlights) = 0);

UPDATE subscription_plans
SET highlights = ARRAY[
  'Unlimited SKUs',
  'Unlimited warehouses',
  'Custom ERP integrations',
  'RFID hardware integration',
  'Custom SLA',
  'Dedicated account manager'
]
WHERE slug = 'enterprise' AND (highlights IS NULL OR cardinality(highlights) = 0);

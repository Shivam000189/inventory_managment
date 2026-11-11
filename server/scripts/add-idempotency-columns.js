import { getPgPool } from '../config/supabase.js'

export async function up() {
  const pool = getPgPool()
  await pool.query(`
    ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS idempotency_key TEXT DEFAULT '';
    ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS request_fingerprint TEXT DEFAULT '';
    CREATE UNIQUE INDEX IF NOT EXISTS uq_sales_orders_idempotency 
    ON sales_orders (business_id, idempotency_key) 
    WHERE idempotency_key IS NOT NULL AND idempotency_key <> '';
  `)
  console.log('✓ sales_orders idempotency columns and unique index applied successfully.')
}

if (process.argv[1]?.endsWith('add-idempotency-columns.js')) {
  up().then(() => process.exit(0)).catch((err) => {
    console.error('Migration failed:', err)
    process.exit(1)
  })
}


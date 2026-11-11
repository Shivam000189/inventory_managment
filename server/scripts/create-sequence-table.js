import { getPgPool } from '../config/supabase.js'

export async function up() {
  const pool = getPgPool()
  await pool.query(`
    CREATE TABLE IF NOT EXISTS invoice_sequences (
      business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      series TEXT NOT NULL DEFAULT 'POS',
      current_value BIGINT NOT NULL DEFAULT 0,
      prefix TEXT NOT NULL DEFAULT 'INV',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (business_id, series)
    );

    CREATE INDEX IF NOT EXISTS idx_invoice_sequences_business 
    ON invoice_sequences (business_id);
  `)
  console.log('✓ invoice_sequences table created or verified successfully.')
}

if (process.argv[1]?.endsWith('create-sequence-table.js')) {
  up().then(() => process.exit(0)).catch((err) => {
    console.error('Migration failed:', err)
    process.exit(1)
  })
}


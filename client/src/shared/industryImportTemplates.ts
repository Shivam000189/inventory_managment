/**
 * Pharmacy Bulk Import Template & Schema Definition
 * Provides CSV schema, column headers, and sample data for Pharmacy inventory.
 */

export interface IndustryTemplateColumn {
  key: string;
  header: string;
  description: string;
  required?: boolean;
}

export interface IndustryTemplateConfig {
  industry: string;
  label: string;
  filenamePrefix: string;
  columns: IndustryTemplateColumn[];
  sampleRows: Record<string, string | number>[];
}

export const INDUSTRY_IMPORT_TEMPLATES: Record<string, IndustryTemplateConfig> = {
  pharmacy: {
    industry: 'pharmacy',
    label: 'Pharmacy & Healthcare',
    filenamePrefix: 'pharmacy_medicines_import_template',
    columns: [
      { key: 'sku', header: 'SKU', description: 'Unique Medicine/Product Code', required: true },
      { key: 'name', header: 'Medicine Name', description: 'Brand/Product name (e.g. Dolo 650mg)', required: true },
      { key: 'genericName', header: 'Generic / Salt Name', description: 'Active pharmaceutical ingredient (e.g. Paracetamol)', required: true },
      { key: 'category', header: 'Category', description: 'Form or therapeutic class (Tablets, Syrups, Injections, Ointments)', required: true },
      { key: 'manufacturer', header: 'Manufacturer', description: 'Pharma company (e.g. Micro Labs, Cipla, Sun Pharma)' },
      { key: 'batchNumber', header: 'Batch Number', description: 'Manufacturing batch / lot number (e.g. B-9824)' },
      { key: 'manufacturingDate', header: 'Mfg Date (YYYY-MM-DD)', description: 'Date of manufacturing' },
      { key: 'expiryDate', header: 'Expiry Date (YYYY-MM-DD)', description: 'Expiry date for shelf-life tracking' },
      { key: 'stock', header: 'Stock (Quantity)', description: 'Current stock count', required: true },
      { key: 'unit', header: 'Unit', description: 'strip, bottle, vial, tube, box, pcs' },
      { key: 'purchasePrice', header: 'Purchase Price', description: 'Purchase cost per unit', required: true },
      { key: 'sellingPrice', header: 'Selling Price', description: 'Retail sale price per unit', required: true },
      { key: 'mrp', header: 'MRP', description: 'Maximum Retail Price printed on packaging' },
      { key: 'gstRate', header: 'GST %', description: 'Tax percentage (e.g. 5, 12, 18)' },
      { key: 'hsnCode', header: 'HSN Code', description: 'Harmonized System of Nomenclature code (e.g. 3004)' },
      { key: 'barcode', header: 'Barcode', description: 'EAN / UPC barcode string' },
      { key: 'description', header: 'Storage / Instructions', description: 'e.g. Store below 25°C in dry place' },
    ],
    sampleRows: [
      {
        sku: 'MED-DOLO-650',
        name: 'Dolo 650mg Tablet',
        genericName: 'Paracetamol 650mg',
        category: 'Tablets',
        manufacturer: 'Micro Labs Ltd',
        batchNumber: 'ML-2026-A1',
        manufacturingDate: '2026-01-15',
        expiryDate: '2028-12-31',
        stock: 250,
        unit: 'strip',
        purchasePrice: 22.5,
        sellingPrice: 34.0,
        mrp: 34.0,
        gstRate: 12,
        hsnCode: '30049060',
        barcode: '8901117002410',
        description: 'Analgesic and antipyretic for fever relief. Store in cool place.',
      },
      {
        sku: 'MED-PAN-40',
        name: 'Pan 40 Tablet',
        genericName: 'Pantoprazole 40mg',
        category: 'Tablets',
        manufacturer: 'Alkem Laboratories',
        batchNumber: 'ALK-8842',
        manufacturingDate: '2026-02-10',
        expiryDate: '2028-08-31',
        stock: 180,
        unit: 'strip',
        purchasePrice: 78.0,
        sellingPrice: 135.0,
        mrp: 155.0,
        gstRate: 12,
        hsnCode: '30049099',
        barcode: '8901234567891',
        description: 'Proton-pump inhibitor for acidity and gastroesophageal reflux.',
      },
      {
        sku: 'MED-AUG-625',
        name: 'Augmentin 625 Duo',
        genericName: 'Amoxicillin 500mg + Clavulanic Acid 125mg',
        category: 'Antibiotics',
        manufacturer: 'GSK Pharmaceuticals',
        batchNumber: 'GSK-4019',
        manufacturingDate: '2026-03-01',
        expiryDate: '2027-11-30',
        stock: 120,
        unit: 'strip',
        purchasePrice: 145.0,
        sellingPrice: 205.0,
        mrp: 223.5,
        gstRate: 12,
        hsnCode: '30041000',
        barcode: '8901234567892',
        description: 'Broad-spectrum antibiotic. Prescription required.',
      },
    ],
  },
  other: {
    industry: 'other',
    label: 'General Products',
    filenamePrefix: 'products_import_template',
    columns: [
      { key: 'sku', header: 'SKU', description: 'Unique Product Code', required: true },
      { key: 'name', header: 'Product Name', description: 'Product title or name', required: true },
      { key: 'category', header: 'Category', description: 'Product category', required: true },
      { key: 'brand', header: 'Brand', description: 'Manufacturer or brand name' },
      { key: 'stock', header: 'Stock (Quantity)', description: 'Current stock count', required: true },
      { key: 'unit', header: 'Unit', description: 'pcs, box, kg, pack, set' },
      { key: 'purchasePrice', header: 'Purchase Price', description: 'Purchase cost per unit', required: true },
      { key: 'sellingPrice', header: 'Selling Price', description: 'Retail sale price per unit', required: true },
      { key: 'mrp', header: 'MRP', description: 'Maximum Retail Price printed on packaging' },
      { key: 'gstRate', header: 'GST %', description: 'Tax percentage (e.g. 5, 12, 18)' },
      { key: 'hsnCode', header: 'HSN Code', description: 'Harmonized System of Nomenclature code' },
      { key: 'barcode', header: 'Barcode', description: 'EAN / UPC barcode string' },
      { key: 'description', header: 'Description', description: 'Optional product notes or details' },
    ],
    sampleRows: [
      {
        sku: 'PRD-001',
        name: 'Classic Spiral Notebook A5',
        category: 'Office & Stationery',
        brand: 'Classmate',
        stock: 120,
        unit: 'pcs',
        purchasePrice: 45.0,
        sellingPrice: 80.0,
        mrp: 85.0,
        gstRate: 12,
        hsnCode: '48201090',
        barcode: '890700100101',
        description: '200 pages ruled 80 GSM natural shade paper.',
      },
      {
        sku: 'PRD-002',
        name: 'Stainless Steel Insulated Water Bottle 750ml',
        category: 'Home & Living',
        brand: 'Milton',
        stock: 45,
        unit: 'pcs',
        purchasePrice: 380.0,
        sellingPrice: 799.0,
        mrp: 899.0,
        gstRate: 18,
        hsnCode: '73239390',
        barcode: '890700100102',
        description: 'Double-walled vacuum insulated flask keeps liquids hot/cold for 24 hours.',
      },
    ],
  },
};

export function getIndustryImportTemplate(rawIndustry?: string): IndustryTemplateConfig {
  const norm = String(rawIndustry || '').toLowerCase().trim();
  if (norm.includes('pharma') || norm.includes('pharam') || norm.includes('chem') || norm.includes('medic') || norm.includes('drug')) {
    return INDUSTRY_IMPORT_TEMPLATES.pharmacy;
  }
  return INDUSTRY_IMPORT_TEMPLATES.other;
}

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateIndustryCsvTemplate(
  rawIndustry?: string,
  businessName?: string
): { filename: string; csvContent: string; headers: string[]; config: IndustryTemplateConfig } {
  const config = getIndustryImportTemplate(rawIndustry);
  const headers = config.columns.map((c) => c.header);
  const headerLine = headers.map(escapeCsvCell).join(',');

  const rowsLines = config.sampleRows.map((row) => {
    return config.columns.map((col) => escapeCsvCell(row[col.key] ?? '')).join(',');
  });

  const csvContent = [headerLine, ...rowsLines].join('\n') + '\n';
  const cleanBizName = businessName ? `_${businessName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20)}` : '';
  const filename = `${config.filenamePrefix}${cleanBizName}.csv`;

  return { filename, csvContent, headers, config };
}

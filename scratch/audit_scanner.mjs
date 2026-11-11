import fs from 'fs';
import path from 'path';

const clientSrc = path.resolve('client/src');
function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(fullPath));
    } else {
      results.push(fullPath);
    }
  });
  return results;
}

const files = walk(clientSrc).map(f => path.relative(process.cwd(), f).split(path.sep).join('/')).sort();

const results = [];

for (const [index, file] of files.entries()) {
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');
  const lineCount = lines.length;
  const ext = path.extname(file);
  const isCss = ext === '.css';
  const isType = ext === '.d.ts' || file.includes('/types/');

  const findings = [];

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;
    const l = line.trim();

    // Check Math.random
    if (l.includes('Math.random()') && !file.includes('landing') && !isCss) {
      findings.push({ line: lineNum, text: l, type: 'RANDOM_IDENTIFIER', desc: 'Uses Math.random() in application logic' });
    }

    // Check Date.now() used to invent IDs or fake dates
    if (l.includes('Date.now()') && !isCss) {
      if (l.includes('${Date.now()}') || l.includes('Date.now().toString') || /id:\s*.*Date\.now\(\)/.test(l) || /reference:\s*.*Date\.now\(\)/.test(l) || /invoiceNumber:\s*.*Date\.now\(\)/.test(l) || /batchNumber:\s*.*Date\.now\(\)/.test(l)) {
        findings.push({ line: lineNum, text: l, type: 'RANDOM_IDENTIFIER', desc: 'Uses Date.now() to generate business identifier/reference' });
      } else if (l.includes('* 86400000') && (l.includes('expiry') || l.includes('Date(') || l.includes('new Date'))) {
        findings.push({ line: lineNum, text: l, type: 'HARDCODED_DATE', desc: 'Fabricates future expiry date using Date.now() offset' });
      }
    }

    // Check sample / mock / fallback arrays or objects
    if (/(?:mock|sample|fallback|dummy|demo)\w*\s*=\s*\[/i.test(l) || /const\s+(?:mock|sample|dummy|demo)\w+/i.test(l)) {
      if (!file.includes('industryImportTemplates') && !file.includes('landing') && !isCss) {
        findings.push({ line: lineNum, text: l, type: 'HARDCODED_BUSINESS_DATA', desc: 'Defines mock/sample/dummy data array or object' });
      }
    }

    // Check hardcoded metrics / trend / percentages in dashboard widgets
    if (/trend\s*=\s*["'][+\-]?\d+%/i.test(l) || /growth\s*=\s*["'][+\-]?\d+%/i.test(l)) {
      findings.push({ line: lineNum, text: l, type: 'HARDCODED_METRIC', desc: 'Hardcoded trend or growth percentage' });
    }

    // Check suspicious calculations / fallbacks
    if (/(?:purchasePrice|sellingPrice|price)\s*\|\|\s*\d+/i.test(l) || /margin\s*\|\|\s*\d+/i.test(l) || /taxRate\s*\|\|\s*\d+/i.test(l)) {
      findings.push({ line: lineNum, text: l, type: 'INCORRECT_CALCULATION', desc: 'Uses fallback assumption in financial/pricing calculation' });
    }

    // Check fallback in API catch
    if (/console\.warn\(.*fallback/i.test(l) || /catch.*fallback/i.test(l)) {
      findings.push({ line: lineNum, text: l, type: 'FALLBACK_DATA_ISSUE', desc: 'Catches API error and silently falls back to local data/simulation' });
    }
  });

  results.push({
    index: index + 1,
    file,
    lineCount,
    ext,
    findingsCount: findings.length,
    findings
  });
}

fs.writeFileSync('scratch/audit_raw_findings.json', JSON.stringify(results, null, 2));
console.log('Processed', results.length, 'files.');
const filesWithFindings = results.filter(r => r.findingsCount > 0);
console.log('Files with automatic findings:', filesWithFindings.length);
let totalFindings = 0;
filesWithFindings.forEach(f => {
  totalFindings += f.findingsCount;
  console.log(`${f.file} (${f.findingsCount}):`);
  f.findings.forEach(fd => console.log(`   L${fd.line} [${fd.type}]: ${fd.desc} -> ${fd.text.slice(0, 90)}`));
});
console.log('Total raw pattern findings:', totalFindings);


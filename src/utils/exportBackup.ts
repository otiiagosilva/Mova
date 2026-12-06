import {
  BackupPayload,
  BankAccount,
  Company,
  FinancialGoal,
  WorkRecord,
} from '../types/mova';
import { computeAggregateStats, computeRecordMetrics, sortRecordsNewestFirst } from './calculations';
import { formatBRL, parseSignedDecimalToCents } from './money';
import { formatDateBR, formatDurationMinutes, formatMonthYearBR } from './time';

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export function generateRecordsCSV(records: WorkRecord[]): string {
  const sorted = sortRecordsNewestFirst(records);
  const headers = [
    'Data',
    'Empresa',
    'Horário Inicial',
    'Horário Final',
    'Intervalo (min)',
    'Duração Efetiva',
    'Recebimento',
    'Passagem / Transporte',
    'Alimentação',
    'Outras Despesas',
    'Total de Despesas',
    'Saldo Líquido',
    'Observações',
  ];

  const rows = sorted.map((rec) => {
    const metrics = computeRecordMetrics(rec);
    return [
      formatDateBR(rec.date),
      rec.companyName,
      rec.startTime || '',
      rec.endTime || '',
      String(rec.unpaidBreakMinutes),
      formatDurationMinutes(metrics.effectiveMinutes),
      formatBRL(rec.grossAmountCents),
      formatBRL(rec.transportExpenseCents),
      formatBRL(rec.foodExpenseCents),
      formatBRL(rec.otherExpenseCents),
      formatBRL(metrics.totalExpensesCents),
      formatBRL(metrics.netBalanceCents),
      rec.notes || '',
    ].map(escapeCsvCell).join(';');
  });

  // UTF-8 BOM for proper accent handling in Excel/Brazil
  return '\uFEFF' + [headers.map(escapeCsvCell).join(';'), ...rows].join('\r\n');
}

export function generateMonthlyReportCSV(monthISO: string, records: WorkRecord[]): string {
  const monthRecords = sortRecordsNewestFirst(
    records.filter((r) => r.date.startsWith(monthISO))
  );
  const stats = computeAggregateStats(monthRecords);

  const summaryRows = [
    ['MOVA — Relatório Mensal', formatMonthYearBR(monthISO)],
    ['Total Recebido', formatBRL(stats.grossTotalCents)],
    ['Total de Despesas', formatBRL(stats.expensesTotalCents)],
    ['Passagem / Transporte', formatBRL(stats.transportTotalCents)],
    ['Alimentação', formatBRL(stats.foodTotalCents)],
    ['Outras Despesas', formatBRL(stats.otherExpensesTotalCents)],
    ['Saldo Líquido', formatBRL(stats.netBalanceCents)],
    ['Dias Trabalhados', String(stats.uniqueDaysWorked)],
    ['Horas Trabalhadas', formatDurationMinutes(stats.totalEffectiveMinutes)],
    ['Média Recebida por Dia', formatBRL(stats.avgGrossPerDayCents)],
    ['Média Líquida por Dia', formatBRL(stats.avgNetPerDayCents)],
    [
      'Média Recebida por Hora',
      stats.avgGrossPerHourCents !== null ? formatBRL(stats.avgGrossPerHourCents) : 'Não disponível',
    ],
    [
      'Média Líquida por Hora',
      stats.avgNetPerHourCents !== null ? formatBRL(stats.avgNetPerHourCents) : 'Não disponível',
    ],
  ]
    .map((row) => row.map(escapeCsvCell).join(';'))
    .join('\r\n');

  const detailCsv = generateRecordsCSV(monthRecords).replace(/^\uFEFF/, '');
  return '\uFEFF' + summaryRows + '\r\n\r\n' + detailCsv;
}

export function createBackupPayload(data: {
  companies: Company[];
  bankAccounts: BankAccount[];
  records: WorkRecord[];
  goals: FinancialGoal[];
}): BackupPayload {
  return {
    app: 'MOVA',
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    companies: data.companies,
    bankAccounts: data.bankAccounts,
    records: data.records,
    goals: data.goals,
  };
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  payload?: BackupPayload;
}

export function validateBackupJSON(rawJson: string): BackupValidationResult {
  try {
    const parsed = JSON.parse(rawJson) as Partial<BackupPayload>;
    if (!parsed || typeof parsed !== 'object') {
      return { valid: false, error: 'O arquivo não contém um objeto JSON válido.' };
    }
    if (parsed.app !== 'MOVA') {
      return { valid: false, error: 'Arquivo não reconhecido como backup oficial do MOVA.' };
    }
    if (!Array.isArray(parsed.companies) || !Array.isArray(parsed.records) || !Array.isArray(parsed.goals)) {
      return { valid: false, error: 'Estrutura do backup incompleta (empresas, registros ou metas ausentes).' };
    }

    for (const c of parsed.companies) {
      if (!c || typeof c.id !== 'string' || typeof c.name !== 'string' || !c.name.trim()) {
        return { valid: false, error: 'Registro de empresa inválido no arquivo de backup.' };
      }
    }

    for (const r of parsed.records) {
      if (
        !r ||
        typeof r.id !== 'string' ||
        typeof r.companyId !== 'string' ||
        typeof r.date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ||
        typeof r.grossAmountCents !== 'number' ||
        !Number.isInteger(r.grossAmountCents) ||
        r.grossAmountCents < 0
      ) {
        return { valid: false, error: 'Registro financeiro inválido no arquivo de backup.' };
      }
    }

    for (const g of parsed.goals) {
      if (
        !g ||
        typeof g.id !== 'string' ||
        (g.type !== 'gross_monthly' && g.type !== 'net_monthly') ||
        typeof g.targetAmountCents !== 'number' ||
        !Number.isInteger(g.targetAmountCents) ||
        g.targetAmountCents <= 0 ||
        typeof g.period !== 'string' ||
        !/^\d{4}-\d{2}$/.test(g.period)
      ) {
        return { valid: false, error: 'Meta financeira inválida no arquivo de backup.' };
      }
    }

    return {
      valid: true,
      payload: {
        app: 'MOVA',
        version: typeof parsed.version === 'string' ? parsed.version : '1.0.0',
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
        companies: parsed.companies,
        bankAccounts: Array.isArray(parsed.bankAccounts) ? parsed.bankAccounts : [],
        records: parsed.records,
        goals: parsed.goals,
      },
    };
  } catch {
    return { valid: false, error: 'Não foi possível ler o arquivo JSON. Verifique se o arquivo não está corrompido.' };
  }
}

function recordSignature(r: Pick<WorkRecord, 'date' | 'companyName' | 'startTime' | 'endTime' | 'grossAmountCents' | 'transportExpenseCents' | 'foodExpenseCents' | 'otherExpenseCents'>): string {
  return [
    r.date,
    r.companyName.trim().toLowerCase(),
    r.startTime || '',
    r.endTime || '',
    r.grossAmountCents,
    r.transportExpenseCents,
    r.foodExpenseCents,
    r.otherExpenseCents,
  ].join('|');
}

export function deduplicateBackupForRestore(
  existing: {
    companies: Company[];
    bankAccounts: BankAccount[];
    records: WorkRecord[];
    goals: FinancialGoal[];
  },
  incoming: BackupPayload,
  ownerId: string
): {
  companiesToAdd: Company[];
  bankAccountsToAdd: BankAccount[];
  recordsToAdd: WorkRecord[];
  goalsToAdd: FinancialGoal[];
  skippedDuplicates: number;
} {
  const existingCompanyIds = new Set(existing.companies.map((c) => c.id));
  const companyNameToId = new Map(
    existing.companies.map((c) => [c.name.trim().toLowerCase(), c.id])
  );

  const companiesToAdd: Company[] = [];
  const companyIdRemap = new Map<string, string>();
  let skippedDuplicates = 0;

  for (const c of incoming.companies) {
    const normalized = c.name.trim().toLowerCase();
    const matchedId = companyNameToId.get(normalized);
    if (existingCompanyIds.has(c.id)) {
      companyIdRemap.set(c.id, c.id);
      skippedDuplicates++;
    } else if (matchedId) {
      companyIdRemap.set(c.id, matchedId);
      skippedDuplicates++;
    } else {
      companiesToAdd.push({
        ...c,
        ownerId,
        status: c.status === 'inactive' ? 'inactive' : 'active',
      });
      companyIdRemap.set(c.id, c.id);
      existingCompanyIds.add(c.id);
      companyNameToId.set(normalized, c.id);
    }
  }

  const existingAccountIds = new Set(existing.bankAccounts.map((a) => a.id));
  const bankAccountsToAdd: BankAccount[] = [];
  for (const a of incoming.bankAccounts) {
    if (existingAccountIds.has(a.id)) {
      skippedDuplicates++;
    } else {
      bankAccountsToAdd.push({
        ...a,
        ownerId,
      });
      existingAccountIds.add(a.id);
    }
  }

  const existingRecordIds = new Set(existing.records.map((r) => r.id));
  const existingSignatures = new Set(existing.records.map(recordSignature));
  const recordsToAdd: WorkRecord[] = [];

  for (const r of incoming.records) {
    const sig = recordSignature(r);
    if (existingRecordIds.has(r.id) || existingSignatures.has(sig)) {
      skippedDuplicates++;
      continue;
    }
    const mappedCompanyId = companyIdRemap.get(r.companyId) ?? r.companyId;
    recordsToAdd.push({
      ...r,
      ownerId,
      companyId: mappedCompanyId,
    });
    existingRecordIds.add(r.id);
    existingSignatures.add(sig);
  }

  const existingGoalIds = new Set(existing.goals.map((g) => g.id));
  const existingGoalKeys = new Set(existing.goals.map((g) => `${g.period}|${g.type}`));
  const goalsToAdd: FinancialGoal[] = [];

  for (const g of incoming.goals) {
    const key = `${g.period}|${g.type}`;
    if (existingGoalIds.has(g.id) || existingGoalKeys.has(key)) {
      skippedDuplicates++;
      continue;
    }
    goalsToAdd.push({
      ...g,
      ownerId,
    });
    existingGoalIds.add(g.id);
    existingGoalKeys.add(key);
  }

  return {
    companiesToAdd,
    bankAccountsToAdd,
    recordsToAdd,
    goalsToAdd,
    skippedDuplicates,
  };
}

export interface ParsedBankStatementEntry {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  amountCents: number; // positive = credit (recebimento), negative = debit (despesa)
  suggestedCategory: 'gross' | 'transport' | 'food' | 'other';
}

function classifyBankDescription(desc: string, amountCents: number): ParsedBankStatementEntry['suggestedCategory'] {
  if (amountCents >= 0) return 'gross';
  const lower = desc.toLowerCase();
  if (/(uber|99|passagem|bilhete|metro|metrô|bus|ônibus|onibus|combust|gasolina|estacionamento|pedagio|pedágio|posto)/.test(lower)) {
    return 'transport';
  }
  if (/(ifood|restaurante|lanch|padaria|mercado|supermercado|cafe|café|almoço|almoco|jantar|refeicao|refeição)/.test(lower)) {
    return 'food';
  }
  return 'other';
}

/**
 * Parses real Brazilian bank statements in OFX (SGML/XML) or CSV format (Nubank, Itaú, Inter, BB, Bradesco, Santander).
 */
export function parseBankStatementFile(content: string, fileName: string): ParsedBankStatementEntry[] {
  const lowerName = fileName.toLowerCase();
  const entries: ParsedBankStatementEntry[] = [];

  if (lowerName.endsWith('.ofx') || content.includes('<STMTTRN>')) {
    const blocks = content.split(/<STMTTRN>/i).slice(1);
    blocks.forEach((block, index) => {
      const dtMatch = block.match(/<DTPOSTED>(\d{8})/i);
      const amtMatch = block.match(/<TRNAMT>([-+]?\d+(?:[.,]\d+)?)/i);
      const memoMatch = block.match(/<MEMO>([^<\r\n]+)/i) ?? block.match(/<NAME>([^<\r\n]+)/i);
      if (!dtMatch || !amtMatch) return;
      const rawDate = dtMatch[1];
      const isoDate = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`;
      const amountCents = parseSignedDecimalToCents(amtMatch[1]);
      if (amountCents === 0) return;
      const description = (memoMatch?.[1] ?? 'Movimentação bancária').trim();
      entries.push({
        id: `ofx-${index}-${rawDate}`,
        date: isoDate,
        description,
        amountCents,
        suggestedCategory: classifyBankDescription(description, amountCents),
      });
    });
    return entries;
  }

  // CSV parsing (supports comma or semicolon delimiter, DD/MM/YYYY or YYYY-MM-DD)
  const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];

  const delimiter = lines[0].includes(';') ? ';' : ',';
  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i].split(delimiter).map((c) => c.replace(/^"|"$/g, '').trim());
    if (cols.length < 2) continue;

    // Find date column
    let isoDate = '';
    for (const col of cols) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(col)) {
        isoDate = col;
        break;
      }
      const brMatch = col.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (brMatch) {
        isoDate = `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
        break;
      }
    }
    if (!isoDate) continue; // skip header or invalid row

    // Find numeric amount column (prefer the last column matching currency/number)
    let amountCents = 0;
    let amountColIdx = -1;
    for (let c = cols.length - 1; c >= 0; c--) {
      if (/^[-+]?(?:R\$\s*)?[\d.,]+$/.test(cols[c]) && !/^\d{2}\/\d{2}\/\d{4}$/.test(cols[c]) && !/^\d{4}-\d{2}-\d{2}$/.test(cols[c])) {
        const parsed = parseSignedDecimalToCents(cols[c]);
        if (parsed !== 0) {
          amountCents = parsed;
          amountColIdx = c;
          break;
        }
      }
    }
    if (amountCents === 0) continue;

    const descParts = cols.filter((col, idx) => idx !== amountColIdx && col !== isoDate && !/^\d{2}\/\d{2}\/\d{4}$/.test(col));
    const description = descParts.join(' — ').trim() || 'Lançamento bancário';

    entries.push({
      id: `csv-${i}-${isoDate}`,
      date: isoDate,
      description,
      amountCents,
      suggestedCategory: classifyBankDescription(description, amountCents),
    });
  }

  return entries;
}

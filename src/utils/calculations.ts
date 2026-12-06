import {
  AggregateStats,
  BankAccount,
  Company,
  CompanyRankingItem,
  DateRange,
  ExpenseCategoryItem,
  FinancialGoal,
  GoalProgress,
  RecordMetrics,
  TimeSeriesPoint,
  WorkRecord,
} from '../types/mova';
import {
  enumerateDatesInRange,
  formatMonthYearBR,
  formatShortDateBR,
  getWeekBoundsMondayToSunday,
  sumNonOverlappingEffectiveMinutes,
  validateAndComputeWorkTime,
} from './time';

export function computeRecordMetrics(record: Pick<
  WorkRecord,
  | 'grossAmountCents'
  | 'transportExpenseCents'
  | 'foodExpenseCents'
  | 'otherExpenseCents'
  | 'startTime'
  | 'endTime'
  | 'unpaidBreakMinutes'
>): RecordMetrics {
  const totalExpensesCents =
    record.transportExpenseCents +
    record.foodExpenseCents +
    record.otherExpenseCents;
  const netBalanceCents = record.grossAmountCents - totalExpensesCents;

  const timeRes = validateAndComputeWorkTime(
    record.startTime,
    record.endTime,
    record.unpaidBreakMinutes
  );

  const hasValidTime = timeRes.valid && timeRes.hasTimes && (timeRes.effectiveMinutes ?? 0) > 0;
  const effectiveMinutes = hasValidTime ? timeRes.effectiveMinutes : null;

  let grossPerHourCents: number | null = null;
  let netPerHourCents: number | null = null;

  if (effectiveMinutes !== null && effectiveMinutes > 0) {
    const hours = effectiveMinutes / 60;
    grossPerHourCents = Math.round(record.grossAmountCents / hours);
    netPerHourCents = Math.round(netBalanceCents / hours);
  }

  return {
    totalExpensesCents,
    netBalanceCents,
    hasValidTime,
    crossesMidnight: timeRes.crossesMidnight,
    grossDurationMinutes: timeRes.grossDurationMinutes,
    effectiveMinutes,
    grossPerHourCents,
    netPerHourCents,
  };
}

export function filterRecords(
  records: WorkRecord[],
  options: {
    range?: DateRange;
    companyId?: string;
    month?: string;
    exactDate?: string;
    searchQuery?: string;
  }
): WorkRecord[] {
  const query = options.searchQuery?.trim().toLowerCase() ?? '';

  return records.filter((rec) => {
    if (options.range) {
      if (rec.date < options.range.startDate || rec.date > options.range.endDate) {
        return false;
      }
    }
    if (options.exactDate && rec.date !== options.exactDate) {
      return false;
    }
    if (options.month && !rec.date.startsWith(options.month)) {
      return false;
    }
    if (options.companyId && options.companyId !== 'all' && rec.companyId !== options.companyId) {
      return false;
    }
    if (query) {
      const hay = `${rec.companyName} ${rec.notes}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

export function sortRecordsNewestFirst(records: WorkRecord[]): WorkRecord[] {
  return [...records].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    const aTime = a.startTime ?? '';
    const bTime = b.startTime ?? '';
    if (aTime !== bTime) return bTime.localeCompare(aTime);
    const aCreated = a.createdAt ?? '';
    const bCreated = b.createdAt ?? '';
    return bCreated.localeCompare(aCreated);
  });
}

export function computeAggregateStats(records: WorkRecord[]): AggregateStats {
  let grossTotalCents = 0;
  let transportTotalCents = 0;
  let foodTotalCents = 0;
  let otherExpensesTotalCents = 0;
  let timedGrossCents = 0;
  let timedNetCents = 0;

  const uniqueDates = new Set<string>();
  const timedEntries: WorkRecord[] = [];

  for (const rec of records) {
    uniqueDates.add(rec.date);
    grossTotalCents += rec.grossAmountCents;
    transportTotalCents += rec.transportExpenseCents;
    foodTotalCents += rec.foodExpenseCents;
    otherExpensesTotalCents += rec.otherExpenseCents;

    const m = computeRecordMetrics(rec);
    if (m.hasValidTime && m.effectiveMinutes !== null && m.effectiveMinutes > 0) {
      timedEntries.push(rec);
      timedGrossCents += rec.grossAmountCents;
      timedNetCents += m.netBalanceCents;
    }
  }

  const expensesTotalCents =
    transportTotalCents + foodTotalCents + otherExpensesTotalCents;
  const netBalanceCents = grossTotalCents - expensesTotalCents;
  const uniqueDaysWorked = uniqueDates.size;

  const avgGrossPerDayCents =
    uniqueDaysWorked > 0 ? Math.round(grossTotalCents / uniqueDaysWorked) : 0;
  const avgNetPerDayCents =
    uniqueDaysWorked > 0 ? Math.round(netBalanceCents / uniqueDaysWorked) : 0;

  const { totalEffectiveMinutes, timedCount } =
    sumNonOverlappingEffectiveMinutes(timedEntries);

  let avgGrossPerHourCents: number | null = null;
  let avgNetPerHourCents: number | null = null;

  if (totalEffectiveMinutes !== null && totalEffectiveMinutes > 0) {
    const hours = totalEffectiveMinutes / 60;
    avgGrossPerHourCents = Math.round(timedGrossCents / hours);
    avgNetPerHourCents = Math.round(timedNetCents / hours);
  }

  return {
    recordCount: records.length,
    grossTotalCents,
    transportTotalCents,
    foodTotalCents,
    otherExpensesTotalCents,
    expensesTotalCents,
    netBalanceCents,
    uniqueDaysWorked,
    totalEffectiveMinutes,
    timedRecordCount: timedCount,
    avgGrossPerDayCents,
    avgNetPerDayCents,
    avgGrossPerHourCents,
    avgNetPerHourCents,
  };
}

export function computeCompanyRankings(
  records: WorkRecord[],
  companies: Company[]
): CompanyRankingItem[] {
  const map = new Map<string, { name: string; status: Company['status']; records: WorkRecord[] }>();

  for (const company of companies) {
    map.set(company.id, {
      name: company.name,
      status: company.status,
      records: [],
    });
  }

  for (const rec of records) {
    const existing = map.get(rec.companyId);
    if (existing) {
      existing.records.push(rec);
    } else {
      map.set(rec.companyId, {
        name: rec.companyName,
        status: 'inactive',
        records: [rec],
      });
    }
  }

  const rankings: CompanyRankingItem[] = [];
  for (const [companyId, entry] of map.entries()) {
    rankings.push({
      companyId,
      companyName: entry.name,
      status: entry.status,
      stats: computeAggregateStats(entry.records),
    });
  }

  // Ranking strictly by net balance descending, then recordCount descending, then name
  rankings.sort((a, b) => {
    if (b.stats.netBalanceCents !== a.stats.netBalanceCents) {
      return b.stats.netBalanceCents - a.stats.netBalanceCents;
    }
    if (b.stats.grossTotalCents !== a.stats.grossTotalCents) {
      return b.stats.grossTotalCents - a.stats.grossTotalCents;
    }
    return a.companyName.localeCompare(b.companyName, 'pt-BR');
  });

  return rankings;
}

export function computeDailySeries(
  records: WorkRecord[],
  range?: DateRange
): TimeSeriesPoint[] {
  const byDate = new Map<string, WorkRecord[]>();
  for (const rec of records) {
    const list = byDate.get(rec.date) ?? [];
    list.push(rec);
    byDate.set(rec.date, list);
  }

  const dates = range
    ? enumerateDatesInRange(range)
    : Array.from(byDate.keys()).sort();

  return dates.map((dateISO) => {
    const dayRecords = byDate.get(dateISO) ?? [];
    const stats = computeAggregateStats(dayRecords);
    return {
      key: dateISO,
      label: formatShortDateBR(dateISO),
      grossCents: stats.grossTotalCents,
      expensesCents: stats.expensesTotalCents,
      netCents: stats.netBalanceCents,
      effectiveMinutes: stats.totalEffectiveMinutes,
      grossPerHourCents: stats.avgGrossPerHourCents,
      netPerHourCents: stats.avgNetPerHourCents,
      recordCount: stats.recordCount,
    };
  });
}

export function computeWeeklySeries(records: WorkRecord[]): TimeSeriesPoint[] {
  const byWeek = new Map<string, { startDate: string; endDate: string; records: WorkRecord[] }>();

  for (const rec of records) {
    const bounds = getWeekBoundsMondayToSunday(rec.date);
    const existing = byWeek.get(bounds.startDate) ?? {
      startDate: bounds.startDate,
      endDate: bounds.endDate,
      records: [],
    };
    existing.records.push(rec);
    byWeek.set(bounds.startDate, existing);
  }

  return Array.from(byWeek.values())
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((bucket) => {
      const stats = computeAggregateStats(bucket.records);
      return {
        key: bucket.startDate,
        label: `${formatShortDateBR(bucket.startDate)}–${formatShortDateBR(bucket.endDate)}`,
        grossCents: stats.grossTotalCents,
        expensesCents: stats.expensesTotalCents,
        netCents: stats.netBalanceCents,
        effectiveMinutes: stats.totalEffectiveMinutes,
        grossPerHourCents: stats.avgGrossPerHourCents,
        netPerHourCents: stats.avgNetPerHourCents,
        recordCount: stats.recordCount,
      };
    });
}

export function computeMonthlySeries(records: WorkRecord[]): TimeSeriesPoint[] {
  const byMonth = new Map<string, WorkRecord[]>();
  for (const rec of records) {
    const monthKey = rec.date.slice(0, 7);
    const list = byMonth.get(monthKey) ?? [];
    list.push(rec);
    byMonth.set(monthKey, list);
  }

  return Array.from(byMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, monthRecords]) => {
      const stats = computeAggregateStats(monthRecords);
      return {
        key: monthKey,
        label: formatMonthYearBR(monthKey).slice(0, 3) + '/' + monthKey.slice(2, 4),
        grossCents: stats.grossTotalCents,
        expensesCents: stats.expensesTotalCents,
        netCents: stats.netBalanceCents,
        effectiveMinutes: stats.totalEffectiveMinutes,
        grossPerHourCents: stats.avgGrossPerHourCents,
        netPerHourCents: stats.avgNetPerHourCents,
        recordCount: stats.recordCount,
      };
    });
}

export function computeExpenseBreakdown(records: WorkRecord[]): ExpenseCategoryItem[] {
  const stats = computeAggregateStats(records);
  const total = stats.expensesTotalCents;
  if (total <= 0) return [];

  const items: ExpenseCategoryItem[] = [];
  if (stats.transportTotalCents > 0) {
    items.push({
      key: 'transport',
      label: 'Passagem / Transporte',
      amountCents: stats.transportTotalCents,
      percentage: (stats.transportTotalCents / total) * 100,
    });
  }
  if (stats.foodTotalCents > 0) {
    items.push({
      key: 'food',
      label: 'Alimentação',
      amountCents: stats.foodTotalCents,
      percentage: (stats.foodTotalCents / total) * 100,
    });
  }
  if (stats.otherExpensesTotalCents > 0) {
    items.push({
      key: 'other',
      label: 'Outras despesas',
      amountCents: stats.otherExpensesTotalCents,
      percentage: (stats.otherExpensesTotalCents / total) * 100,
    });
  }

  return items;
}

export function computeGoalProgress(
  goal: FinancialGoal,
  records: WorkRecord[]
): GoalProgress {
  const monthRecords = records.filter((r) => r.date.startsWith(goal.period));
  const stats = computeAggregateStats(monthRecords);
  const currentAmountCents =
    goal.type === 'gross_monthly' ? stats.grossTotalCents : stats.netBalanceCents;
  const percentage =
    goal.targetAmountCents > 0
      ? Math.max(0, (currentAmountCents / goal.targetAmountCents) * 100)
      : 0;
  const remainingCents = Math.max(0, goal.targetAmountCents - currentAmountCents);

  return {
    goal,
    currentAmountCents,
    percentage,
    remainingCents,
    achieved: currentAmountCents >= goal.targetAmountCents,
  };
}

export function computeBankAccountCurrentBalanceCents(
  account: BankAccount,
  records: WorkRecord[]
): number {
  let delta = 0;
  for (const rec of records) {
    if (rec.bankAccountId === account.id) {
      delta += computeRecordMetrics(rec).netBalanceCents;
    }
  }
  return account.initialBalanceCents + delta;
}

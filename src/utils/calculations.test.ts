import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAggregateStats,
  computeCompanyRankings,
  computeExpenseBreakdown,
  computeGoalProgress,
  computeRecordMetrics,
} from './calculations';
import { formatBRL, parseBRLInputToCents } from './money';
import {
  formatDurationMinutes,
  getWeekBoundsMondayToSunday,
  validateAndComputeWorkTime,
} from './time';
import { Company, FinancialGoal, WorkRecord } from '../types/mova';

function makeRecord(overrides: Partial<WorkRecord>): WorkRecord {
  return {
    id: overrides.id ?? 'rec-1',
    ownerId: overrides.ownerId ?? 'user-1',
    companyId: overrides.companyId ?? 'comp-1',
    companyName: overrides.companyName ?? 'Empresa Teste',
    date: overrides.date ?? '2026-12-01',
    startTime: overrides.startTime,
    endTime: overrides.endTime,
    unpaidBreakMinutes: overrides.unpaidBreakMinutes ?? 0,
    grossAmountCents: overrides.grossAmountCents ?? 0,
    transportExpenseCents: overrides.transportExpenseCents ?? 0,
    foodExpenseCents: overrides.foodExpenseCents ?? 0,
    otherExpenseCents: overrides.otherExpenseCents ?? 0,
    notes: overrides.notes ?? '',
  };
}

test('money formatting and integer cents parsing stay accurate', () => {
  assert.equal(parseBRLInputToCents('150,00'), 15000);
  assert.equal(parseBRLInputToCents('R$ 1.234,56'), 123456);
  assert.equal(formatBRL(123456), 'R$ 1.234,56');
  assert.equal(formatBRL(-4500), '-R$ 45,00');
});

test('single record metrics: net balance, expenses, duration with unpaid break, hourly rates', () => {
  const rec = makeRecord({
    startTime: '09:00',
    endTime: '18:00',
    unpaidBreakMinutes: 60,
    grossAmountCents: 30000, // R$ 300,00
    transportExpenseCents: 2000, // R$ 20,00
    foodExpenseCents: 3500, // R$ 35,00
    otherExpenseCents: 500, // R$ 5,00
  });

  const m = computeRecordMetrics(rec);
  assert.equal(m.totalExpensesCents, 6000);
  assert.equal(m.netBalanceCents, 24000);
  assert.equal(m.hasValidTime, true);
  assert.equal(m.crossesMidnight, false);
  assert.equal(m.grossDurationMinutes, 540);
  assert.equal(m.effectiveMinutes, 480); // 8 hours
  assert.equal(m.grossPerHourCents, 3750); // R$ 37,50/h
  assert.equal(m.netPerHourCents, 3000); // R$ 30,00/h
  assert.equal(formatDurationMinutes(m.effectiveMinutes), '8h00');
});

test('midnight crossing shift calculates duration properly', () => {
  const res = validateAndComputeWorkTime('22:00', '06:30', 30);
  assert.equal(res.valid, true);
  assert.equal(res.crossesMidnight, true);
  assert.equal(res.grossDurationMinutes, 510); // 8h30
  assert.equal(res.effectiveMinutes, 480); // 8h00
});

test('rejects unpaid break exceeding work duration', () => {
  const res = validateAndComputeWorkTime('10:00', '12:00', 150);
  assert.equal(res.valid, false);
  assert.ok(res.error);
});

test('multiple records on same day count 1 unique worked day and merge overlapping intervals', () => {
  const rec1 = makeRecord({
    id: 'r1',
    date: '2026-12-01',
    companyId: 'c1',
    companyName: 'Alfa',
    startTime: '08:00',
    endTime: '12:00', // 4h
    grossAmountCents: 20000,
    transportExpenseCents: 1000,
  });
  const rec2 = makeRecord({
    id: 'r2',
    date: '2026-12-01',
    companyId: 'c2',
    companyName: 'Beta',
    startTime: '11:00', // overlaps 11:00-12:00 (1h overlap)
    endTime: '15:00',   // union 08:00-15:00 = 7h (420 min), not 8h!
    grossAmountCents: 15000,
    foodExpenseCents: 2000,
  });

  const stats = computeAggregateStats([rec1, rec2]);
  assert.equal(stats.recordCount, 2);
  assert.equal(stats.uniqueDaysWorked, 1);
  assert.equal(stats.grossTotalCents, 35000);
  assert.equal(stats.expensesTotalCents, 3000);
  assert.equal(stats.netBalanceCents, 32000);
  assert.equal(stats.totalEffectiveMinutes, 420); // 7h00 non-overlapping
  assert.equal(stats.avgNetPerDayCents, 32000);
});

test('records without times do not invent hours or dilute hourly productivity', () => {
  const timed = makeRecord({
    id: 'r1',
    date: '2026-12-01',
    startTime: '09:00',
    endTime: '13:00', // 4h
    grossAmountCents: 20000, // R$ 200 -> R$ 50/h
  });
  const untimed = makeRecord({
    id: 'r2',
    date: '2026-12-02',
    grossAmountCents: 10000, // R$ 100, no hours
  });

  const onlyUntimed = computeAggregateStats([untimed]);
  assert.equal(onlyUntimed.totalEffectiveMinutes, null);
  assert.equal(onlyUntimed.avgGrossPerHourCents, null);
  assert.equal(onlyUntimed.avgNetPerHourCents, null);
  assert.equal(onlyUntimed.uniqueDaysWorked, 1);

  const mixed = computeAggregateStats([timed, untimed]);
  assert.equal(mixed.uniqueDaysWorked, 2);
  assert.equal(mixed.totalEffectiveMinutes, 240);
  // Hourly average ONLY considers timed record (R$ 200 / 4h = R$ 50/h), not R$ 300 / 4h!
  assert.equal(mixed.avgGrossPerHourCents, 5000);
  assert.equal(mixed.avgNetPerHourCents, 5000);
});

test('company ranking sorts by net balance rather than gross earnings', () => {
  const companies: Company[] = [
    { id: 'c1', ownerId: 'u1', name: 'Alto Bruto Alto Gasto', status: 'active' },
    { id: 'c2', ownerId: 'u1', name: 'Maior Saldo Líquido', status: 'active' },
  ];
  const records: WorkRecord[] = [
    makeRecord({
      id: 'r1',
      companyId: 'c1',
      companyName: 'Alto Bruto Alto Gasto',
      grossAmountCents: 50000,
      otherExpenseCents: 35000, // net = 15000
    }),
    makeRecord({
      id: 'r2',
      companyId: 'c2',
      companyName: 'Maior Saldo Líquido',
      grossAmountCents: 30000,
      transportExpenseCents: 2000, // net = 28000
    }),
  ];

  const ranking = computeCompanyRankings(records, companies);
  assert.equal(ranking[0].companyId, 'c2');
  assert.equal(ranking[0].stats.netBalanceCents, 28000);
  assert.equal(ranking[1].companyId, 'c1');
  assert.equal(ranking[1].stats.netBalanceCents, 15000);
});

test('expense breakdown omits zero categories and computes exact percentages', () => {
  const rec = makeRecord({
    transportExpenseCents: 3000,
    foodExpenseCents: 7000,
    otherExpenseCents: 0,
  });
  const breakdown = computeExpenseBreakdown([rec]);
  assert.equal(breakdown.length, 2);
  assert.equal(breakdown[0].key, 'transport');
  assert.equal(breakdown[0].percentage, 30);
  assert.equal(breakdown[1].key, 'food');
  assert.equal(breakdown[1].percentage, 70);
});

test('weekly bounds run Monday to Sunday and goal progress calculates accurately', () => {
  // 2026-12-02 is a Wednesday
  const week = getWeekBoundsMondayToSunday('2026-12-02');
  assert.equal(week.startDate, '2026-11-30'); // Monday
  assert.equal(week.endDate, '2026-12-06');   // Sunday

  const goal: FinancialGoal = {
    id: 'g1',
    ownerId: 'u1',
    type: 'net_monthly',
    targetAmountCents: 100000,
    period: '2026-12',
  };
  const recs = [
    makeRecord({ date: '2026-12-01', grossAmountCents: 80000, foodExpenseCents: 20000 }), // net 60000
    makeRecord({ date: '2026-11-30', grossAmountCents: 50000 }), // different month, ignored
  ];
  const progress = computeGoalProgress(goal, recs);
  assert.equal(progress.currentAmountCents, 60000);
  assert.equal(progress.remainingCents, 40000);
  assert.equal(progress.percentage, 60);
  assert.equal(progress.achieved, false);
});

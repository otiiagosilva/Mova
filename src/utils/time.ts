import { DateRange, PeriodPreset } from '../types/mova';

const BRAZIL_TZ = 'America/Sao_Paulo';

export function getBrazilTodayISO(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BRAZIL_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getBrazilCurrentMonthISO(now: Date = new Date()): string {
  return getBrazilTodayISO(now).slice(0, 7);
}

export function formatDateBR(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function formatShortDateBR(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [, m, d] = isoDate.split('-');
  return `${d}/${m}`;
}

export function formatMonthYearBR(monthIso: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthIso)) return monthIso;
  const [yearStr, monthStr] = monthIso.split('-');
  const months = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
  ];
  const idx = Number.parseInt(monthStr, 10) - 1;
  return `${months[idx] ?? monthStr} de ${yearStr}`;
}

export function getWeekdayLabelPT(isoDate: string): string {
  const date = parseISODateUTC(isoDate);
  if (!date) return '';
  const labels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  return labels[date.getUTCDay()] ?? '';
}

export function getGreetingPT(now: Date = new Date()): string {
  const hourStr = new Intl.DateTimeFormat('pt-BR', {
    timeZone: BRAZIL_TZ,
    hour: '2-digit',
    hour12: false,
  }).format(now);
  const hour = Number.parseInt(hourStr, 10);
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function parseISODateUTC(isoDate: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

export function toISODateUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoDate: string, deltaDays: number): string {
  const dt = parseISODateUTC(isoDate);
  if (!dt) return isoDate;
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return toISODateUTC(dt);
}

/**
 * Returns Monday..Sunday DateRange containing referenceISO.
 */
export function getWeekBoundsMondayToSunday(referenceISO: string): DateRange {
  const dt = parseISODateUTC(referenceISO) ?? new Date();
  const day = dt.getUTCDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const start = new Date(dt);
  start.setUTCDate(dt.getUTCDate() + diffToMonday);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  return {
    startDate: toISODateUTC(start),
    endDate: toISODateUTC(end),
  };
}

export function getMonthBounds(monthISO: string): DateRange {
  const [y, m] = monthISO.split('-').map((n) => Number.parseInt(n, 10));
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 0));
  return {
    startDate: toISODateUTC(start),
    endDate: toISODateUTC(end),
  };
}

export function shiftMonthISO(monthISO: string, deltaMonths: number): string {
  const [y, m] = monthISO.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  return `${yy}-${mm}`;
}

export function getDateRangeForPreset(
  preset: PeriodPreset,
  customRange?: DateRange,
  referenceTodayISO: string = getBrazilTodayISO()
): DateRange {
  switch (preset) {
    case 'this_week':
      return getWeekBoundsMondayToSunday(referenceTodayISO);
    case 'this_month':
      return getMonthBounds(referenceTodayISO.slice(0, 7));
    case 'last_month':
      return getMonthBounds(shiftMonthISO(referenceTodayISO.slice(0, 7), -1));
    case 'custom': {
      const start = customRange?.startDate || referenceTodayISO;
      const end = customRange?.endDate || referenceTodayISO;
      return start <= end ? { startDate: start, endDate: end } : { startDate: end, endDate: start };
    }
  }
}

export function getPreviousDateRangeForPreset(
  preset: PeriodPreset,
  currentRange: DateRange
): DateRange | null {
  switch (preset) {
    case 'this_week':
      return {
        startDate: addDaysISO(currentRange.startDate, -7),
        endDate: addDaysISO(currentRange.endDate, -7),
      };
    case 'this_month': {
      const prevMonth = shiftMonthISO(currentRange.startDate.slice(0, 7), -1);
      return getMonthBounds(prevMonth);
    }
    case 'last_month': {
      const prevMonth = shiftMonthISO(currentRange.startDate.slice(0, 7), -1);
      return getMonthBounds(prevMonth);
    }
    case 'custom': {
      const s = parseISODateUTC(currentRange.startDate);
      const e = parseISODateUTC(currentRange.endDate);
      if (!s || !e) return null;
      const spanDays = Math.round((e.getTime() - s.getTime()) / 86_400_000) + 1;
      return {
        startDate: addDaysISO(currentRange.startDate, -spanDays),
        endDate: addDaysISO(currentRange.startDate, -1),
      };
    }
  }
}

export function isMonthIncomplete(monthISO: string, todayISO: string = getBrazilTodayISO()): boolean {
  const currentMonth = todayISO.slice(0, 7);
  if (monthISO > currentMonth) return true;
  if (monthISO < currentMonth) return false;
  const bounds = getMonthBounds(monthISO);
  return todayISO < bounds.endDate;
}

export function enumerateDatesInRange(range: DateRange): string[] {
  const start = parseISODateUTC(range.startDate);
  const end = parseISODateUTC(range.endDate);
  if (!start || !end || start > end) return [];
  const result: string[] = [];
  const cursor = new Date(start);
  let safety = 0;
  while (cursor <= end && safety < 400) {
    result.push(toISODateUTC(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    safety++;
  }
  return result;
}

/**
 * Validates and parses HH:mm into minutes from 00:00 (0..1439). Returns null if empty/invalid.
 */
export function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const trimmed = timeStr.trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) return null;
  const [h, m] = trimmed.split(':').map((n) => Number.parseInt(n, 10));
  return h * 60 + m;
}

export interface TimeValidationResult {
  valid: boolean;
  hasTimes: boolean;
  crossesMidnight: boolean;
  grossDurationMinutes: number | null;
  effectiveMinutes: number | null;
  error?: string;
}

export function validateAndComputeWorkTime(
  startTime?: string,
  endTime?: string,
  unpaidBreakMinutes: number = 0
): TimeValidationResult {
  const hasStart = Boolean(startTime && startTime.trim() !== '');
  const hasEnd = Boolean(endTime && endTime.trim() !== '');

  if (!hasStart && !hasEnd) {
    if (unpaidBreakMinutes < 0 || !Number.isInteger(unpaidBreakMinutes)) {
      return {
        valid: false,
        hasTimes: false,
        crossesMidnight: false,
        grossDurationMinutes: null,
        effectiveMinutes: null,
        error: 'Informe um intervalo válido em minutos.',
      };
    }
    return {
      valid: true,
      hasTimes: false,
      crossesMidnight: false,
      grossDurationMinutes: null,
      effectiveMinutes: null,
    };
  }

  if (hasStart !== hasEnd) {
    return {
      valid: false,
      hasTimes: false,
      crossesMidnight: false,
      grossDurationMinutes: null,
      effectiveMinutes: null,
      error: 'Informe o horário de início e término juntos ou deixe ambos em branco.',
    };
  }

  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);

  if (startMin === null || endMin === null) {
    return {
      valid: false,
      hasTimes: false,
      crossesMidnight: false,
      grossDurationMinutes: null,
      effectiveMinutes: null,
      error: 'Formato de horário inválido. Use HH:MM.',
    };
  }

  if (startMin === endMin) {
    return {
      valid: false,
      hasTimes: true,
      crossesMidnight: false,
      grossDurationMinutes: 0,
      effectiveMinutes: null,
      error: 'O horário de término não pode ser igual ao horário de início.',
    };
  }

  const crossesMidnight = endMin < startMin;
  const grossDurationMinutes = crossesMidnight
    ? 1440 - startMin + endMin
    : endMin - startMin;

  if (!Number.isInteger(unpaidBreakMinutes) || unpaidBreakMinutes < 0) {
    return {
      valid: false,
      hasTimes: true,
      crossesMidnight,
      grossDurationMinutes,
      effectiveMinutes: null,
      error: 'O intervalo não pode ser negativo.',
    };
  }

  if (unpaidBreakMinutes > grossDurationMinutes) {
    return {
      valid: false,
      hasTimes: true,
      crossesMidnight,
      grossDurationMinutes,
      effectiveMinutes: null,
      error: 'O intervalo não remunerado não pode ser maior que a duração total do trabalho.',
    };
  }

  const effectiveMinutes = grossDurationMinutes - unpaidBreakMinutes;
  if (effectiveMinutes <= 0) {
    return {
      valid: false,
      hasTimes: true,
      crossesMidnight,
      grossDurationMinutes,
      effectiveMinutes: 0,
      error: 'O tempo efetivamente trabalhado deve ser maior que zero.',
    };
  }

  return {
    valid: true,
    hasTimes: true,
    crossesMidnight,
    grossDurationMinutes,
    effectiveMinutes,
  };
}

export function formatDurationMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes) || minutes <= 0) {
    return 'Não disponível';
  }
  const rounded = Math.round(minutes);
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return `${h}h${String(m).padStart(2, '0')}`;
}

export interface TimeInterval {
  startEpochMin: number;
  endEpochMin: number;
  unpaidBreakMinutes: number;
}

/**
 * Merges overlapping work intervals across dates so overlapping records on the same day
 * are never double-counted in total hours worked.
 * For non-overlapping intervals, durations are summed normally.
 */
export function sumNonOverlappingEffectiveMinutes(
  entries: Array<{ date: string; startTime?: string; endTime?: string; unpaidBreakMinutes: number }>
): { totalEffectiveMinutes: number | null; timedCount: number } {
  const intervals: TimeInterval[] = [];

  for (const entry of entries) {
    const res = validateAndComputeWorkTime(entry.startTime, entry.endTime, entry.unpaidBreakMinutes);
    if (!res.valid || !res.hasTimes || res.grossDurationMinutes === null || res.effectiveMinutes === null) {
      continue;
    }
    const dayObj = parseISODateUTC(entry.date);
    const startMin = parseTimeToMinutes(entry.startTime);
    if (!dayObj || startMin === null) continue;

    const dayEpochMin = Math.floor(dayObj.getTime() / 60_000);
    const absStart = dayEpochMin + startMin;
    const absEnd = absStart + res.grossDurationMinutes;
    intervals.push({
      startEpochMin: absStart,
      endEpochMin: absEnd,
      unpaidBreakMinutes: entry.unpaidBreakMinutes,
    });
  }

  if (intervals.length === 0) {
    return { totalEffectiveMinutes: null, timedCount: 0 };
  }

  // Sort by startEpochMin ascending
  intervals.sort((a, b) => a.startEpochMin - b.startEpochMin || a.endEpochMin - b.endEpochMin);

  // Group overlapping intervals and track union gross span minus breaks within each merged cluster
  let totalMinutes = 0;
  let clusterStart = intervals[0].startEpochMin;
  let clusterEnd = intervals[0].endEpochMin;
  let clusterBreak = intervals[0].unpaidBreakMinutes;

  for (let i = 1; i < intervals.length; i++) {
    const curr = intervals[i];
    if (curr.startEpochMin < clusterEnd) {
      // Overlap: extend cluster end without double-counting the overlapping window
      if (curr.endEpochMin > clusterEnd) {
        clusterEnd = curr.endEpochMin;
      }
      // Keep max break within the overlapping span so break isn't over-subtracted against merged span
      clusterBreak = Math.max(clusterBreak, curr.unpaidBreakMinutes);
    } else {
      const span = clusterEnd - clusterStart;
      totalMinutes += Math.max(0, span - Math.min(span, clusterBreak));
      clusterStart = curr.startEpochMin;
      clusterEnd = curr.endEpochMin;
      clusterBreak = curr.unpaidBreakMinutes;
    }
  }

  const finalSpan = clusterEnd - clusterStart;
  totalMinutes += Math.max(0, finalSpan - Math.min(finalSpan, clusterBreak));

  return {
    totalEffectiveMinutes: totalMinutes > 0 ? totalMinutes : null,
    timedCount: intervals.length,
  };
}

export function formatBRL(cents: number): string {
  const safeCents = Number.isFinite(cents) ? Math.round(cents) : 0;
  const isNegative = safeCents < 0;
  const absValue = Math.abs(safeCents) / 100;
  const formatted = absValue.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return isNegative ? `-R$ ${formatted}` : `R$ ${formatted}`;
}

export function formatBRLCompact(cents: number): string {
  const safeCents = Number.isFinite(cents) ? Math.round(cents) : 0;
  const value = safeCents / 100;
  if (Math.abs(value) >= 1000) {
    return `${value < 0 ? '-' : ''}R$ ${(Math.abs(value) / 1000).toLocaleString('pt-BR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })}k`;
  }
  return formatBRL(safeCents);
}

/**
 * Formats integer cents for masked BRL input fields (e.g., 15000 -> "150,00").
 */
export function centsToInputText(cents: number): string {
  const safeCents = Number.isFinite(cents) ? Math.max(0, Math.round(cents)) : 0;
  return (safeCents / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Parses a Brazilian masked numeric string (e.g., "1.250,50" or "R$ 150,00" or digits) into integer cents.
 */
export function parseBRLInputToCents(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;

  // Check if user typed digits-only mask or formatted Brazilian string
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (!digitsOnly) return 0;

  // Bounded up to R$ 10.000.000,00 (1_000_000_000 cents)
  const parsed = Number.parseInt(digitsOnly, 10);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(parsed, 1_000_000_000);
}

/**
 * Applies a live Brazilian currency mask as the user types digits.
 * Input "1234" -> "12,34", returns both masked text and integer cents.
 */
export function applyBRLMask(raw: string): { text: string; cents: number } {
  const cents = parseBRLInputToCents(raw);
  return {
    text: centsToInputText(cents),
    cents,
  };
}

/**
 * Parses a signed Brazilian decimal string (e.g. from CSV/OFX or initial balance) into integer cents.
 */
export function parseSignedDecimalToCents(raw: string): number {
  const cleaned = raw.trim().replace(/[R$\s]/g, '');
  if (!cleaned) return 0;
  const isNeg = cleaned.startsWith('-');
  const unsigned = cleaned.replace(/^[-+]/, '');

  let normalized = unsigned;
  if (unsigned.includes(',') && unsigned.includes('.')) {
    // Decide which is decimal separator by last index
    if (unsigned.lastIndexOf(',') > unsigned.lastIndexOf('.')) {
      normalized = unsigned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = unsigned.replace(/,/g, '');
    }
  } else if (unsigned.includes(',')) {
    normalized = unsigned.replace(',', '.');
  }

  const num = Number.parseFloat(normalized);
  if (!Number.isFinite(num)) return 0;
  const cents = Math.round(num * 100);
  return isNeg ? -cents : cents;
}

export function formatPercent(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

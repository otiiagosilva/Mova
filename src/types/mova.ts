export type LanguageCode = 'pt-BR';
export type CurrencyCode = 'BRL';
export type DateFormatCode = 'DD/MM/YYYY';
export type TimezoneCode = 'America/Sao_Paulo';

export type CompanyStatus = 'active' | 'inactive';
export type BankAccountType = 'corrente' | 'poupanca' | 'digital' | 'carteira';
export type GoalType = 'gross_monthly' | 'net_monthly';

export type PeriodPreset = 'this_week' | 'this_month' | 'last_month' | 'custom';

export interface DateRange {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  language: LanguageCode;
  currency: CurrencyCode;
  dateFormat: DateFormatCode;
  timezone: TimezoneCode;
  createdAt?: string;
  updatedAt?: string;
}

export interface Company {
  id: string;
  ownerId: string;
  name: string;
  status: CompanyStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface BankAccount {
  id: string;
  ownerId: string;
  bankCode: string;
  bankName: string;
  nickname: string;
  accountType: BankAccountType;
  initialBalanceCents: number;
  status: CompanyStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkRecord {
  id: string;
  ownerId: string;
  companyId: string;
  companyName: string;
  bankAccountId?: string;
  date: string;       // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string;   // HH:mm
  unpaidBreakMinutes: number;
  grossAmountCents: number;
  transportExpenseCents: number;
  foodExpenseCents: number;
  otherExpenseCents: number;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface FinancialGoal {
  id: string;
  ownerId: string;
  type: GoalType;
  targetAmountCents: number;
  period: string; // YYYY-MM
  createdAt?: string;
  updatedAt?: string;
}

export interface RecordMetrics {
  totalExpensesCents: number;
  netBalanceCents: number;
  hasValidTime: boolean;
  crossesMidnight: boolean;
  grossDurationMinutes: number | null;
  effectiveMinutes: number | null;
  grossPerHourCents: number | null;
  netPerHourCents: number | null;
}

export interface AggregateStats {
  recordCount: number;
  grossTotalCents: number;
  transportTotalCents: number;
  foodTotalCents: number;
  otherExpensesTotalCents: number;
  expensesTotalCents: number;
  netBalanceCents: number;
  uniqueDaysWorked: number;
  totalEffectiveMinutes: number | null; // null if zero records have valid hours
  timedRecordCount: number;
  avgGrossPerDayCents: number;
  avgNetPerDayCents: number;
  avgGrossPerHourCents: number | null;
  avgNetPerHourCents: number | null;
}

export interface CompanyRankingItem {
  companyId: string;
  companyName: string;
  status: CompanyStatus;
  stats: AggregateStats;
}

export interface TimeSeriesPoint {
  key: string;
  label: string;
  grossCents: number;
  expensesCents: number;
  netCents: number;
  effectiveMinutes: number | null;
  grossPerHourCents: number | null;
  netPerHourCents: number | null;
  recordCount: number;
}

export interface ExpenseCategoryItem {
  key: 'transport' | 'food' | 'other';
  label: string;
  amountCents: number;
  percentage: number;
}

export interface GoalProgress {
  goal: FinancialGoal;
  currentAmountCents: number;
  percentage: number;
  remainingCents: number;
  achieved: boolean;
}

export interface BackupPayload {
  app: 'MOVA';
  version: string;
  exportedAt: string;
  companies: Company[];
  bankAccounts: BankAccount[];
  records: WorkRecord[];
  goals: FinancialGoal[];
}

export type AppRoute =
  | 'dashboard'
  | 'register'
  | 'history'
  | 'reports'
  | 'companies'
  | 'goals'
  | 'settings';

export type ReportSubTab = 'weekly' | 'monthly' | 'analytics';

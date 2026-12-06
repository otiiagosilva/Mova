import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Building2, Check, Plus } from 'lucide-react';
import { BankAccount, Company, WorkRecord } from '../types/mova';
import { computeRecordMetrics } from '../utils/calculations';
import { applyBRLMask, centsToInputText, formatBRL } from '../utils/money';
import {
  formatDurationMinutes,
  getBrazilTodayISO,
  validateAndComputeWorkTime,
} from '../utils/time';

interface RecordFormViewProps {
  companies: Company[];
  bankAccounts: BankAccount[];
  editingRecord: WorkRecord | null;
  onCreateCompanyInline: (name: string) => Promise<Company>;
  onSaveRecord: (
    payload: Omit<WorkRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => Promise<void>;
  onCancel: () => void;
}

export const RecordFormView: React.FC<RecordFormViewProps> = ({
  companies,
  bankAccounts,
  editingRecord,
  onCreateCompanyInline,
  onSaveRecord,
  onCancel,
}) => {
  const activeCompanies = useMemo(
    () =>
      companies.filter(
        (c) => c.status === 'active' || c.id === editingRecord?.companyId
      ),
    [companies, editingRecord]
  );

  const activeAccounts = useMemo(
    () =>
      bankAccounts.filter(
        (a) => a.status === 'active' || a.id === editingRecord?.bankAccountId
      ),
    [bankAccounts, editingRecord]
  );

  const [date, setDate] = useState(editingRecord?.date ?? getBrazilTodayISO());
  const [companyId, setCompanyId] = useState(
    editingRecord?.companyId ?? activeCompanies[0]?.id ?? ''
  );
  const [bankAccountId, setBankAccountId] = useState(
    editingRecord?.bankAccountId ?? ''
  );
  const [startTime, setStartTime] = useState(editingRecord?.startTime ?? '');
  const [endTime, setEndTime] = useState(editingRecord?.endTime ?? '');
  const [breakText, setBreakText] = useState(
    editingRecord ? String(editingRecord.unpaidBreakMinutes) : '0'
  );

  const [grossText, setGrossText] = useState(
    centsToInputText(editingRecord?.grossAmountCents ?? 0)
  );
  const [grossCents, setGrossCents] = useState(
    editingRecord?.grossAmountCents ?? 0
  );

  const [transportText, setTransportText] = useState(
    centsToInputText(editingRecord?.transportExpenseCents ?? 0)
  );
  const [transportCents, setTransportCents] = useState(
    editingRecord?.transportExpenseCents ?? 0
  );

  const [foodText, setFoodText] = useState(
    centsToInputText(editingRecord?.foodExpenseCents ?? 0)
  );
  const [foodCents, setFoodCents] = useState(
    editingRecord?.foodExpenseCents ?? 0
  );

  const [otherText, setOtherText] = useState(
    centsToInputText(editingRecord?.otherExpenseCents ?? 0)
  );
  const [otherCents, setOtherCents] = useState(
    editingRecord?.otherExpenseCents ?? 0
  );

  const [notes, setNotes] = useState(editingRecord?.notes ?? '');

  // Inline company creator
  const [showNewCompany, setShowNewCompany] = useState(activeCompanies.length === 0);
  const [newCompanyName, setNewCompanyName] = useState('');
  const [creatingCompany, setCreatingCompany] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!companyId && activeCompanies.length > 0) {
      setCompanyId(activeCompanies[0].id);
    }
  }, [activeCompanies, companyId]);

  const parsedBreakMinutes = useMemo(() => {
    const cleaned = breakText.trim();
    if (!cleaned) return 0;
    const val = Number.parseInt(cleaned, 10);
    return Number.isFinite(val) ? val : -1;
  }, [breakText]);

  const timeValidation = useMemo(
    () => validateAndComputeWorkTime(startTime, endTime, parsedBreakMinutes),
    [startTime, endTime, parsedBreakMinutes]
  );

  const livePreview = useMemo(
    () =>
      computeRecordMetrics({
        grossAmountCents: grossCents,
        transportExpenseCents: transportCents,
        foodExpenseCents: foodCents,
        otherExpenseCents: otherCents,
        startTime: timeValidation.valid ? startTime : undefined,
        endTime: timeValidation.valid ? endTime : undefined,
        unpaidBreakMinutes: Math.max(0, parsedBreakMinutes),
      }),
    [
      grossCents,
      transportCents,
      foodCents,
      otherCents,
      timeValidation.valid,
      startTime,
      endTime,
      parsedBreakMinutes,
    ]
  );

  const handleCreateInlineCompany = async () => {
    const trimmed = newCompanyName.trim();
    if (!trimmed) {
      setFieldErrors((prev) => ({
        ...prev,
        newCompany: 'Digite o nome da empresa ou contratante.',
      }));
      return;
    }
    setCreatingCompany(true);
    try {
      const created = await onCreateCompanyInline(trimmed);
      setCompanyId(created.id);
      setNewCompanyName('');
      setShowNewCompany(false);
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.newCompany;
        delete next.company;
        return next;
      });
    } finally {
      setCreatingCompany(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      errors.date = 'Informe uma data válida.';
    }
    if (!companyId) {
      errors.company = 'Selecione ou cadastre uma empresa ou contratante.';
    }
    if (!timeValidation.valid && timeValidation.error) {
      errors.time = timeValidation.error;
    }
    if (grossCents < 0) {
      errors.gross = 'O valor recebido não pode ser negativo.';
    }
    if (notes.trim().length > 500) {
      errors.notes = 'As observações devem ter no máximo 500 caracteres.';
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const selectedCompany = companies.find((c) => c.id === companyId);
    if (!selectedCompany) {
      setFieldErrors({ company: 'Empresa selecionada não encontrada.' });
      return;
    }

    setSubmitting(true);
    try {
      await onSaveRecord(
        {
          companyId: selectedCompany.id,
          companyName: selectedCompany.name,
          bankAccountId: bankAccountId || undefined,
          date,
          startTime: timeValidation.hasTimes ? startTime : undefined,
          endTime: timeValidation.hasTimes ? endTime : undefined,
          unpaidBreakMinutes: Math.max(0, parsedBreakMinutes),
          grossAmountCents: grossCents,
          transportExpenseCents: transportCents,
          foodExpenseCents: foodCents,
          otherExpenseCents: otherCents,
          notes: notes.trim(),
        },
        editingRecord?.id
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Voltar"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-[#E6ECF4] hover:bg-[#F3F6FA] text-[#172B45] flex items-center justify-center transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#172B45]">
              {editingRecord ? 'Editar Registro' : 'Novo Registro'}
            </h1>
            <p className="text-xs sm:text-sm text-[#718096]">
              Registre trabalho, recebimento, despesas e horários
            </p>
          </div>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Group 1: Main Info */}
          <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
              INFORMAÇÕES PRINCIPAIS
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="record-date" className="block text-sm font-semibold text-[#172B45] mb-1.5">
                  Data do trabalho
                </label>
                <input
                  id="record-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45] focus:outline-none focus:border-[#0B2D5B]"
                />
                {fieldErrors.date && (
                  <p className="mt-1 text-xs font-medium text-[#DC5555]">{fieldErrors.date}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="record-company" className="block text-sm font-semibold text-[#172B45]">
                    Empresa / Contratante
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewCompany((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B2D5B] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showNewCompany ? 'Fechar' : 'Nova empresa'}</span>
                  </button>
                </div>
                <select
                  id="record-company"
                  value={companyId}
                  onChange={(e) => setCompanyId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45] focus:outline-none focus:border-[#0B2D5B]"
                >
                  <option value="">Selecione uma empresa...</option>
                  {activeCompanies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {fieldErrors.company && (
                  <p className="mt-1 text-xs font-medium text-[#DC5555]">{fieldErrors.company}</p>
                )}
              </div>
            </div>

            {showNewCompany && (
              <div className="p-3.5 rounded-xl bg-[#F3F6FA] border border-[#E6ECF4] space-y-2.5">
                <label htmlFor="inline-company-name" className="block text-xs font-semibold text-[#172B45]">
                  Cadastrar nova empresa rapidamente
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="inline-company-name"
                    type="text"
                    value={newCompanyName}
                    onChange={(e) => setNewCompanyName(e.target.value)}
                    placeholder="Ex.: Logística Brasil Ltda"
                    maxLength={120}
                    className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E6ECF4] bg-white text-sm text-[#172B45] focus:outline-none focus:border-[#0B2D5B]"
                  />
                  <button
                    type="button"
                    onClick={handleCreateInlineCompany}
                    disabled={creatingCompany}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0B2D5B] text-white text-xs font-semibold hover:bg-[#09244A] inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <Building2 className="w-4 h-4" />
                    <span>{creatingCompany ? 'Salvando...' : 'Adicionar empresa'}</span>
                  </button>
                </div>
                {fieldErrors.newCompany && (
                  <p className="text-xs font-medium text-[#DC5555]">{fieldErrors.newCompany}</p>
                )}
              </div>
            )}

            {/* Time pickers (optional, midnight-safe) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1 items-end">
              <div>
                <label htmlFor="record-start-time" className="block text-sm font-semibold text-[#172B45] mb-1.5 whitespace-nowrap">
                  Início <span className="text-xs font-normal text-[#718096]">(opcional)</span>
                </label>
                <input
                  id="record-start-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45] tabular-nums focus:outline-none focus:border-[#0B2D5B]"
                />
              </div>

              <div>
                <label htmlFor="record-end-time" className="block text-sm font-semibold text-[#172B45] mb-1.5 whitespace-nowrap">
                  Término <span className="text-xs font-normal text-[#718096]">(opcional)</span>
                </label>
                <input
                  id="record-end-time"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45] tabular-nums focus:outline-none focus:border-[#0B2D5B]"
                />
              </div>

              <div>
                <label htmlFor="record-break" className="block text-sm font-semibold text-[#172B45] mb-1.5 whitespace-nowrap">
                  Intervalo (min)
                </label>
                <input
                  id="record-break"
                  type="number"
                  min={0}
                  max={1440}
                  step={1}
                  value={breakText}
                  onChange={(e) => setBreakText(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45] tabular-nums focus:outline-none focus:border-[#0B2D5B]"
                />
              </div>
            </div>

            {timeValidation.crossesMidnight && timeValidation.valid && (
              <p className="text-xs font-medium text-[#0B2D5B]">
                Turno noturno identificado: o horário ultrapassa a meia-noite e será contabilizado integralmente.
              </p>
            )}

            {fieldErrors.time && (
              <p role="alert" className="text-xs font-semibold text-[#DC5555]">
                {fieldErrors.time}
              </p>
            )}

            {activeAccounts.length > 0 && (
              <div>
                <label htmlFor="record-bank-account" className="block text-sm font-semibold text-[#172B45] mb-1.5">
                  Conta bancária vinculada <span className="text-xs font-normal text-[#718096]">(opcional)</span>
                </label>
                <select
                  id="record-bank-account"
                  value={bankAccountId}
                  onChange={(e) => setBankAccountId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45] focus:outline-none focus:border-[#0B2D5B]"
                >
                  <option value="">Sem vínculo bancário</option>
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.nickname} ({acc.bankName})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </section>

          {/* Group 2: Earnings & Expenses */}
          <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
              RECEBIMENTO E DESPESAS
            </h2>

            <div>
              <label htmlFor="record-gross" className="block text-sm font-semibold text-[#172B45] mb-1.5">
                Valor recebido
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[#20B56B]">
                  R$
                </span>
                <input
                  id="record-gross"
                  type="text"
                  inputMode="numeric"
                  value={grossText}
                  onChange={(e) => {
                    const masked = applyBRLMask(e.target.value);
                    setGrossText(masked.text);
                    setGrossCents(masked.cents);
                  }}
                  className="w-full min-h-[48px] pl-11 pr-4 py-2.5 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-base font-bold text-[#172B45] tabular-nums focus:outline-none focus:border-[#0B2D5B]"
                />
              </div>
              {fieldErrors.gross && (
                <p className="mt-1 text-xs font-medium text-[#DC5555]">{fieldErrors.gross}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div>
                <label htmlFor="record-transport" className="block text-sm font-semibold text-[#172B45] mb-1.5">
                  Passagem / transporte
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#718096]">
                    R$
                  </span>
                  <input
                    id="record-transport"
                    type="text"
                    inputMode="numeric"
                    value={transportText}
                    onChange={(e) => {
                      const masked = applyBRLMask(e.target.value);
                      setTransportText(masked.text);
                      setTransportCents(masked.cents);
                    }}
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm font-semibold text-[#172B45] tabular-nums focus:outline-none focus:border-[#0B2D5B]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="record-food" className="block text-sm font-semibold text-[#172B45] mb-1.5">
                  Alimentação
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#718096]">
                    R$
                  </span>
                  <input
                    id="record-food"
                    type="text"
                    inputMode="numeric"
                    value={foodText}
                    onChange={(e) => {
                      const masked = applyBRLMask(e.target.value);
                      setFoodText(masked.text);
                      setFoodCents(masked.cents);
                    }}
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm font-semibold text-[#172B45] tabular-nums focus:outline-none focus:border-[#0B2D5B]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="record-other" className="block text-sm font-semibold text-[#172B45] mb-1.5">
                  Outras despesas
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#718096]">
                    R$
                  </span>
                  <input
                    id="record-other"
                    type="text"
                    inputMode="numeric"
                    value={otherText}
                    onChange={(e) => {
                      const masked = applyBRLMask(e.target.value);
                      setOtherText(masked.text);
                      setOtherCents(masked.cents);
                    }}
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm font-semibold text-[#172B45] tabular-nums focus:outline-none focus:border-[#0B2D5B]"
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="record-notes" className="block text-sm font-semibold text-[#172B45] mb-1.5">
                Observações <span className="text-xs font-normal text-[#718096]">(opcional)</span>
              </label>
              <textarea
                id="record-notes"
                rows={3}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Detalhes adicionais sobre o trabalho realizado..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45] focus:outline-none focus:border-[#0B2D5B]"
              />
              {fieldErrors.notes && (
                <p className="mt-1 text-xs font-medium text-[#DC5555]">{fieldErrors.notes}</p>
              )}
            </div>
          </section>
        </div>

        {/* Automatic Live Preview Summary */}
        <aside className="lg:col-span-5 space-y-4 lg:sticky lg:top-6">
          <div className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
              RESUMO AUTOMÁTICO
            </h2>

            <div className="p-4 rounded-xl bg-[#0B2D5B] text-white">
              <span className="text-xs font-medium text-[#E6ECF4]/80 uppercase tracking-wider">
                Saldo líquido previsto
              </span>
              <p
                data-testid="form-preview-net"
                className={`mt-1 text-2xl font-bold tabular-nums ${
                  livePreview.netBalanceCents >= 0 ? 'text-white' : 'text-[#FCA5A5]'
                }`}
              >
                {formatBRL(livePreview.netBalanceCents)}
              </p>
            </div>

            <dl className="divide-y divide-[#E6ECF4] text-sm tabular-nums">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[#718096]">Total recebido</dt>
                <dd className="font-bold text-[#0B2D5B]">{formatBRL(grossCents)}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[#718096]">Total de despesas</dt>
                <dd className="font-bold text-[#DC5555]">
                  {formatBRL(livePreview.totalExpensesCents)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[#718096]">Duração efetiva</dt>
                <dd className="font-semibold text-[#172B45]">
                  {formatDurationMinutes(livePreview.effectiveMinutes)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[#718096]">Ganho bruto por hora</dt>
                <dd className="font-semibold text-[#172B45]">
                  {livePreview.grossPerHourCents !== null
                    ? formatBRL(livePreview.grossPerHourCents)
                    : 'Não disponível'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[#718096]">Ganho líquido por hora</dt>
                <dd className="font-bold text-[#20B56B]">
                  {livePreview.netPerHourCents !== null
                    ? formatBRL(livePreview.netPerHourCents)
                    : 'Não disponível'}
                </dd>
              </div>
            </dl>

            <div className="pt-2 flex flex-col gap-2.5">
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0B2D5B] hover:bg-[#09244A] text-white font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{submitting ? 'SALVANDO...' : 'SALVAR REGISTRO'}</span>
              </button>

              <button
                type="button"
                onClick={onCancel}
                className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#F3F6FA] hover:bg-[#E6ECF4] text-[#172B45] font-semibold text-sm transition-colors cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  Clock,
  Edit3,
  Eye,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Company, WorkRecord } from '../types/mova';
import {
  computeAggregateStats,
  computeRecordMetrics,
  filterRecords,
  sortRecordsNewestFirst,
} from '../utils/calculations';
import { formatBRL } from '../utils/money';
import { formatDateBR, formatDurationMinutes } from '../utils/time';

interface HistoryViewProps {
  records: WorkRecord[];
  companies: Company[];
  initialCompanyFilter?: string;
  onClearInitialCompanyFilter?: () => void;
  onEditRecord: (record: WorkRecord) => void;
  onDeleteRecord: (recordId: string) => Promise<void>;
  onNewRecord: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  records,
  companies,
  initialCompanyFilter,
  onClearInitialCompanyFilter,
  onEditRecord,
  onDeleteRecord,
  onNewRecord,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState(initialCompanyFilter || 'all');
  const [filterMode, setFilterMode] = useState<'all' | 'date' | 'month' | 'range'>('all');
  const [exactDate, setExactDate] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');

  const [detailRecord, setDetailRecord] = useState<WorkRecord | null>(null);
  const [confirmDeleteRecord, setConfirmDeleteRecord] = useState<WorkRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const companiesMap = useMemo(
    () => new Map(companies.map((c) => [c.id, c.name])),
    [companies]
  );

  const filtered = useMemo(() => {
    const res = filterRecords(records, {
      searchQuery,
      companyId: companyFilter,
      exactDate: filterMode === 'date' ? exactDate : undefined,
      month: filterMode === 'month' ? monthFilter : undefined,
      range:
        filterMode === 'range' && rangeStart && rangeEnd
          ? rangeStart <= rangeEnd
            ? { startDate: rangeStart, endDate: rangeEnd }
            : { startDate: rangeEnd, endDate: rangeStart }
          : undefined,
    });
    return sortRecordsNewestFirst(res);
  }, [records, searchQuery, companyFilter, filterMode, exactDate, monthFilter, rangeStart, rangeEnd]);

  const summaryStats = useMemo(() => computeAggregateStats(filtered), [filtered]);

  const handleConfirmDelete = async () => {
    if (!confirmDeleteRecord) return;
    setDeleting(true);
    try {
      await onDeleteRecord(confirmDeleteRecord.id);
      setConfirmDeleteRecord(null);
      if (detailRecord?.id === confirmDeleteRecord.id) {
        setDetailRecord(null);
      }
    } finally {
      setDeleting(false);
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setCompanyFilter('all');
    setFilterMode('all');
    setExactDate('');
    setMonthFilter('');
    setRangeStart('');
    setRangeEnd('');
    onClearInitialCompanyFilter?.();
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#172B45]">
            Histórico Completo
          </h1>
          <p className="text-xs sm:text-sm text-[#718096]">
            Consulte, filtre, edite ou exclua qualquer registro de trabalho
          </p>
        </div>

        <button
          type="button"
          onClick={onNewRecord}
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0B2D5B] hover:bg-[#09244A] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Novo registro</span>
        </button>
      </header>

      {/* Filters Panel */}
      <section className="bg-white border border-[#E6ECF4] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#718096] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              aria-label="Pesquisar por empresa ou observação"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar por empresa..."
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45] focus:outline-none focus:border-[#0B2D5B]"
            />
          </div>

          <select
            aria-label="Filtrar por empresa"
            value={companyFilter}
            onChange={(e) => {
              setCompanyFilter(e.target.value);
              onClearInitialCompanyFilter?.();
            }}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45] focus:outline-none focus:border-[#0B2D5B]"
          >
            <option value="all">Todas as empresas</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.status === 'inactive' ? '(Inativa)' : ''}
              </option>
            ))}
          </select>

          <select
            aria-label="Tipo de filtro de data"
            value={filterMode}
            onChange={(e) => setFilterMode(e.target.value as 'all' | 'date' | 'month' | 'range')}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45] focus:outline-none focus:border-[#0B2D5B]"
          >
            <option value="all">Todas as datas</option>
            <option value="date">Filtrar por data específica</option>
            <option value="month">Filtrar por mês</option>
            <option value="range">Filtrar por período</option>
          </select>
        </div>

        {filterMode === 'date' && (
          <div className="max-w-xs">
            <label htmlFor="history-exact-date" className="block text-xs font-semibold text-[#718096] mb-1">
              Data exata
            </label>
            <input
              id="history-exact-date"
              type="date"
              value={exactDate}
              onChange={(e) => setExactDate(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45]"
            />
          </div>
        )}

        {filterMode === 'month' && (
          <div className="max-w-xs">
            <label htmlFor="history-month" className="block text-xs font-semibold text-[#718096] mb-1">
              Mês de referência
            </label>
            <input
              id="history-month"
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45]"
            />
          </div>
        )}

        {filterMode === 'range' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
            <div>
              <label htmlFor="history-range-start" className="block text-xs font-semibold text-[#718096] mb-1">
                Data inicial
              </label>
              <input
                id="history-range-start"
                type="date"
                value={rangeStart}
                onChange={(e) => setRangeStart(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45]"
              />
            </div>
            <div>
              <label htmlFor="history-range-end" className="block text-xs font-semibold text-[#718096] mb-1">
                Data final
              </label>
              <input
                id="history-range-end"
                type="date"
                value={rangeEnd}
                onChange={(e) => setRangeEnd(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45]"
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E6ECF4] text-xs text-[#718096] tabular-nums">
          <span>
            Exibindo <strong className="text-[#172B45]">{filtered.length}</strong>{' '}
            {filtered.length === 1 ? 'registro' : 'registros'} · Total líquido:{' '}
            <strong className={summaryStats.netBalanceCents >= 0 ? 'text-[#20B56B]' : 'text-[#DC5555]'}>
              {formatBRL(summaryStats.netBalanceCents)}
            </strong>
          </span>

          {(searchQuery || companyFilter !== 'all' || filterMode !== 'all') && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-[#0B2D5B] hover:underline cursor-pointer"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </section>

      {/* Records List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E6ECF4] rounded-2xl p-8 text-center">
          <p className="text-sm font-medium text-[#718096]">
            {records.length === 0
              ? 'Nenhum trabalho registrado ainda.'
              : 'Nenhum registro encontrado com os filtros aplicados.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3" data-testid="history-records-list">
          {filtered.map((rec) => {
            const m = computeRecordMetrics(rec);
            const companyLabel = companiesMap.get(rec.companyId) ?? rec.companyName;

            return (
              <article
                key={rec.id}
                className="bg-white border border-[#E6ECF4] rounded-2xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#718096] tabular-nums">
                      <span>{formatDateBR(rec.date)}</span>
                      {rec.startTime && rec.endTime ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            {rec.startTime} às {rec.endTime} ({formatDurationMinutes(m.effectiveMinutes)})
                          </span>
                        </>
                      ) : (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Horário: Não disponível</span>
                        </>
                      )}
                    </div>
                    <h2 className="mt-1 text-base font-bold text-[#172B45] truncate">
                      {companyLabel}
                    </h2>
                  </div>

                  <div className="text-right tabular-nums">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
                      Saldo líquido
                    </span>
                    <span
                      className={`text-lg font-bold ${
                        m.netBalanceCents >= 0 ? 'text-[#20B56B]' : 'text-[#DC5555]'
                      }`}
                    >
                      {formatBRL(m.netBalanceCents)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E6ECF4] text-xs tabular-nums">
                  <div>
                    <span className="text-[#718096] block">Recebido</span>
                    <span className="font-bold text-[#0B2D5B]">{formatBRL(rec.grossAmountCents)}</span>
                  </div>
                  <div>
                    <span className="text-[#718096] block">Passagem</span>
                    <span className="font-semibold text-[#172B45]">{formatBRL(rec.transportExpenseCents)}</span>
                  </div>
                  <div>
                    <span className="text-[#718096] block">Alimentação</span>
                    <span className="font-semibold text-[#172B45]">{formatBRL(rec.foodExpenseCents)}</span>
                  </div>
                  <div>
                    <span className="text-[#718096] block">Outras despesas</span>
                    <span className="font-semibold text-[#172B45]">{formatBRL(rec.otherExpenseCents)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E6ECF4]">
                  <button
                    type="button"
                    onClick={() => setDetailRecord(rec)}
                    aria-label={`Ver detalhes de ${companyLabel} em ${formatDateBR(rec.date)}`}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-[#172B45] bg-[#F3F6FA] hover:bg-[#E6ECF4] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Detalhes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditRecord(rec)}
                    aria-label={`Editar registro de ${companyLabel} em ${formatDateBR(rec.date)}`}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-[#0B2D5B] bg-[#0B2D5B]/8 hover:bg-[#0B2D5B]/15 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteRecord(rec)}
                    aria-label={`Excluir registro de ${companyLabel} em ${formatDateBR(rec.date)}`}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-[#DC5555] bg-[#DC5555]/10 hover:bg-[#DC5555]/20 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Detail Modal */}
      {detailRecord && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-modal-title"
          className="fixed inset-0 z-50 bg-[#172B45]/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E6ECF4] rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="detail-modal-title" className="text-lg font-bold text-[#172B45]">
                  {companiesMap.get(detailRecord.companyId) ?? detailRecord.companyName}
                </h2>
                <p className="text-xs text-[#718096] mt-0.5 tabular-nums">
                  Registro de {formatDateBR(detailRecord.date)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailRecord(null)}
                aria-label="Fechar detalhes"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[#F3F6FA] hover:bg-[#E6ECF4] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(() => {
              const m = computeRecordMetrics(detailRecord);
              return (
                <dl className="divide-y divide-[#E6ECF4] text-sm tabular-nums">
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-[#718096]">Horário</dt>
                    <dd className="font-semibold text-[#172B45]">
                      {detailRecord.startTime && detailRecord.endTime
                        ? `${detailRecord.startTime} – ${detailRecord.endTime}`
                        : 'Não disponível'}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-[#718096]">Intervalo não remunerado</dt>
                    <dd className="font-semibold text-[#172B45]">
                      {detailRecord.unpaidBreakMinutes} min
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-[#718096]">Duração efetiva</dt>
                    <dd className="font-semibold text-[#172B45]">
                      {formatDurationMinutes(m.effectiveMinutes)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-[#718096]">Recebimento bruto</dt>
                    <dd className="font-bold text-[#0B2D5B]">{formatBRL(detailRecord.grossAmountCents)}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-[#718096]">Passagem / Transporte</dt>
                    <dd className="font-semibold text-[#172B45]">{formatBRL(detailRecord.transportExpenseCents)}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-[#718096]">Alimentação</dt>
                    <dd className="font-semibold text-[#172B45]">{formatBRL(detailRecord.foodExpenseCents)}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-[#718096]">Outras despesas</dt>
                    <dd className="font-semibold text-[#172B45]">{formatBRL(detailRecord.otherExpenseCents)}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-[#718096]">Saldo líquido</dt>
                    <dd className={`font-bold ${m.netBalanceCents >= 0 ? 'text-[#20B56B]' : 'text-[#DC5555]'}`}>
                      {formatBRL(m.netBalanceCents)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-[#718096]">Ganho líquido por hora</dt>
                    <dd className="font-semibold text-[#172B45]">
                      {m.netPerHourCents !== null ? formatBRL(m.netPerHourCents) : 'Não disponível'}
                    </dd>
                  </div>
                </dl>
              );
            })()}

            {detailRecord.notes && (
              <div className="p-3 rounded-xl bg-[#F3F6FA] border border-[#E6ECF4]">
                <span className="block text-xs font-semibold text-[#718096] mb-1">Observações</span>
                <p className="text-sm text-[#172B45] whitespace-pre-wrap">{detailRecord.notes}</p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const target = detailRecord;
                  setDetailRecord(null);
                  onEditRecord(target);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B2D5B] text-white text-sm font-semibold cursor-pointer"
              >
                Editar registro
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteRecord && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          className="fixed inset-0 z-50 bg-[#172B45]/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E6ECF4] rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 id="delete-modal-title" className="text-lg font-bold text-[#172B45]">
              Confirmar exclusão
            </h2>
            <p className="text-sm text-[#718096]">
              Deseja excluir o registro de{' '}
              <strong className="text-[#172B45]">
                {companiesMap.get(confirmDeleteRecord.companyId) ?? confirmDeleteRecord.companyName}
              </strong>{' '}
              em <strong className="text-[#172B45]">{formatDateBR(confirmDeleteRecord.date)}</strong>? Os indicadores e gráficos serão recalculados automaticamente.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteRecord(null)}
                disabled={deleting}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#F3F6FA] text-[#172B45] text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#DC5555] hover:bg-[#C64545] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {deleting ? 'Excluindo...' : 'Excluir definitivamente'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

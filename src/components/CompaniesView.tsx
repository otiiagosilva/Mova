import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Building2,
  Edit3,
  ExternalLink,
  Plus,
  Trash2,
} from 'lucide-react';
import { Company, DateRange, PeriodPreset, WorkRecord } from '../types/mova';
import { computeCompanyRankings, filterRecords } from '../utils/calculations';
import { formatBRL } from '../utils/money';
import { formatDurationMinutes, getBrazilTodayISO, getDateRangeForPreset } from '../utils/time';
import { PeriodFilterBar } from './PeriodFilterBar';

interface CompaniesViewProps {
  companies: Company[];
  records: WorkRecord[];
  onCreateCompany: (name: string) => Promise<Company>;
  onUpdateCompany: (id: string, updates: { name?: string; status?: Company['status'] }) => Promise<void>;
  onDeleteCompany: (id: string) => Promise<void>;
  onViewCompanyHistory: (companyId: string) => void;
}

export const CompaniesView: React.FC<CompaniesViewProps> = ({
  companies,
  records,
  onCreateCompany,
  onUpdateCompany,
  onDeleteCompany,
  onViewCompanyHistory,
}) => {
  const todayISO = getBrazilTodayISO();
  const [useAllTime, setUseAllTime] = useState(true);
  const [preset, setPreset] = useState<PeriodPreset>('this_month');
  const [customRange, setCustomRange] = useState<DateRange>({
    startDate: todayISO.slice(0, 8) + '01',
    endDate: todayISO,
  });

  const [newName, setNewName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const resolvedRange = useMemo(
    () => getDateRangeForPreset(preset, customRange, todayISO),
    [preset, customRange, todayISO]
  );

  const filteredRecords = useMemo(
    () => (useAllTime ? records : filterRecords(records, { range: resolvedRange })),
    [records, useAllTime, resolvedRange]
  );

  const rankings = useMemo(
    () => computeCompanyRankings(filteredRecords, companies),
    [filteredRecords, companies]
  );

  const totalRecordCountByCompany = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of records) {
      map.set(r.companyId, (map.get(r.companyId) ?? 0) + 1);
    }
    return map;
  }, [records]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setFormError('Informe o nome da empresa ou contratante.');
      return;
    }
    if (companies.some((c) => c.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      setFormError('Já existe uma empresa cadastrada com esse nome.');
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      await onCreateCompany(trimmed);
      setNewName('');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (companyId: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) return;
    await onUpdateCompany(companyId, { name: trimmed });
    setEditingId(null);
    setEditingName('');
  };

  const handleDeleteOrDeactivate = async (company: Company) => {
    const linkedCount = totalRecordCountByCompany.get(company.id) ?? 0;
    if (linkedCount > 0) {
      await onUpdateCompany(company.id, { status: 'inactive' });
      setActionMessage(
        `"${company.name}" possui ${linkedCount} registro(s) vinculado(s) e foi desativada para preservar o histórico financeiro.`
      );
    } else {
      await onDeleteCompany(company.id);
      setActionMessage(`Empresa "${company.name}" excluída.`);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#172B45]">
            Empresas e Contratantes
          </h1>
          <p className="text-xs sm:text-sm text-[#718096]">
            Gerencie empresas e compare o ranking por saldo líquido real
          </p>
        </div>

        <button
          type="button"
          onClick={() => setUseAllTime((v) => !v)}
          className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            useAllTime
              ? 'bg-[#0B2D5B] text-white border-[#0B2D5B]'
              : 'bg-white text-[#172B45] border-[#E6ECF4] hover:bg-[#F3F6FA]'
          }`}
        >
          {useAllTime ? 'Todo o histórico' : 'Filtrando por período'}
        </button>
      </header>

      {!useAllTime && (
        <PeriodFilterBar
          preset={preset}
          onPresetChange={setPreset}
          customRange={customRange}
          onCustomRangeChange={setCustomRange}
          resolvedRange={resolvedRange}
        />
      )}

      {/* Add Company Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white border border-[#E6ECF4] rounded-2xl p-5 space-y-3"
      >
        <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
          CADASTRAR NOVA EMPRESA
        </h2>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            aria-label="Nome da empresa ou contratante"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={120}
            placeholder="Nome da empresa ou contratante..."
            className="flex-1 min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45] focus:outline-none focus:border-[#0B2D5B]"
          />
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0B2D5B] hover:bg-[#09244A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'Cadastrando...' : 'Cadastrar empresa'}</span>
          </button>
        </div>
        {formError && <p className="text-xs font-medium text-[#DC5555]">{formError}</p>}
      </form>

      {actionMessage && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-[#0B2D5B]/8 border border-[#0B2D5B]/20 text-sm text-[#172B45] flex items-center justify-between gap-3"
        >
          <span>{actionMessage}</span>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            className="text-xs font-bold text-[#0B2D5B] hover:underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Company Ranking List */}
      {rankings.length === 0 ? (
        <div className="bg-white border border-[#E6ECF4] rounded-2xl p-8 text-center">
          <Building2 className="w-8 h-8 text-[#718096] mx-auto" />
          <p className="mt-3 text-sm font-medium text-[#718096]">
            Nenhuma empresa cadastrada ainda. Cadastre sua primeira empresa acima ou ao criar um registro.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
            RANKING POR SALDO LÍQUIDO
          </h2>

          <div className="space-y-3">
            {rankings.map((item, idx) => {
              const companyObj = companies.find((c) => c.id === item.companyId);
              const linkedTotal = totalRecordCountByCompany.get(item.companyId) ?? 0;
              const isEditing = editingId === item.companyId;

              return (
                <article
                  key={item.companyId}
                  className="bg-white border border-[#E6ECF4] rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs text-[#718096]">
                        <span className="font-bold text-[#0B2D5B] tabular-nums">
                          #{idx + 1}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {item.status === 'active' ? 'Ativa' : 'Inativa (histórico preservado)'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {item.stats.recordCount} {item.stats.recordCount === 1 ? 'registro' : 'registros'}
                        </span>
                      </div>

                      {isEditing ? (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            maxLength={120}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#0B2D5B] bg-[#F3F6FA] text-sm font-semibold text-[#172B45]"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(item.companyId)}
                            className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#0B2D5B] text-white text-xs font-semibold cursor-pointer"
                          >
                            Salvar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#F3F6FA] text-[#172B45] text-xs font-semibold cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <h3 className="mt-1 text-lg font-bold text-[#172B45] truncate">
                          {item.companyName}
                        </h3>
                      )}
                    </div>

                    <div className="text-right tabular-nums">
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
                        Saldo líquido
                      </span>
                      <span
                        className={`text-xl font-bold ${
                          item.stats.netBalanceCents >= 0 ? 'text-[#20B56B]' : 'text-[#DC5555]'
                        }`}
                      >
                        {formatBRL(item.stats.netBalanceCents)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-3 border-t border-[#E6ECF4] text-xs tabular-nums">
                    <div>
                      <span className="text-[#718096] block">Recebido</span>
                      <span className="font-bold text-[#0B2D5B]">{formatBRL(item.stats.grossTotalCents)}</span>
                    </div>
                    <div>
                      <span className="text-[#718096] block">Despesas</span>
                      <span className="font-bold text-[#DC5555]">{formatBRL(item.stats.expensesTotalCents)}</span>
                    </div>
                    <div>
                      <span className="text-[#718096] block">Dias trabalhados</span>
                      <span className="font-bold text-[#172B45]">{item.stats.uniqueDaysWorked}</span>
                    </div>
                    <div>
                      <span className="text-[#718096] block">Horas trabalhadas</span>
                      <span className="font-bold text-[#172B45]">
                        {formatDurationMinutes(item.stats.totalEffectiveMinutes)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#718096] block">Média líquida/dia</span>
                      <span className="font-bold text-[#172B45]">
                        {item.stats.uniqueDaysWorked > 0
                          ? formatBRL(item.stats.avgNetPerDayCents)
                          : 'Não disponível'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#718096] block">Média líquida/hora</span>
                      <span className="font-bold text-[#20B56B]">
                        {item.stats.avgNetPerHourCents !== null
                          ? formatBRL(item.stats.avgNetPerHourCents)
                          : 'Não disponível'}
                      </span>
                    </div>
                  </div>

                  {companyObj && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E6ECF4]">
                      <button
                        type="button"
                        onClick={() => onViewCompanyHistory(item.companyId)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-[#0B2D5B] hover:bg-[#F3F6FA] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Consultar histórico</span>
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(companyObj.id);
                            setEditingName(companyObj.name);
                          }}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-[#172B45] bg-[#F3F6FA] hover:bg-[#E6ECF4] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>

                        {companyObj.status === 'active' ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteOrDeactivate(companyObj)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-[#DC5555] bg-[#DC5555]/10 hover:bg-[#DC5555]/20 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {linkedTotal > 0 ? (
                              <>
                                <Archive className="w-3.5 h-3.5" />
                                <span>Desativar</span>
                              </>
                            ) : (
                              <>
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Excluir</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onUpdateCompany(companyObj.id, { status: 'active' })}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-[#20B56B] bg-[#20B56B]/10 hover:bg-[#20B56B]/20 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <ArchiveRestore className="w-3.5 h-3.5" />
                            <span>Reativar</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

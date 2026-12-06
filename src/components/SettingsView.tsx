import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  FileSpreadsheet,
  HardDrive,
  Landmark,
  LogOut,
  Plus,
  Shield,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BackupPayload,
  BankAccount,
  BankAccountType,
  Company,
  FinancialGoal,
  UserProfile,
  WorkRecord,
} from '../types/mova';
import { BRAZILIAN_BANKS } from '../utils/brazilianBanks';
import { computeBankAccountCurrentBalanceCents } from '../utils/calculations';
import {
  createBackupPayload,
  deduplicateBackupForRestore,
  generateMonthlyReportCSV,
  generateRecordsCSV,
  parseBankStatementFile,
  ParsedBankStatementEntry,
  validateBackupJSON,
} from '../utils/exportBackup';
import { applyBRLMask, formatBRL } from '../utils/money';
import { formatDateBR, getBrazilCurrentMonthISO } from '../utils/time';

interface SettingsViewProps {
  profile: UserProfile;
  isCloudMode: boolean;
  firebaseAvailable: boolean;
  companies: Company[];
  bankAccounts: BankAccount[];
  records: WorkRecord[];
  goals: FinancialGoal[];
  onUpdateProfileName: (name: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onCreateBankAccount: (
    payload: Omit<BankAccount, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onDeleteBankAccount: (id: string) => Promise<void>;
  onImportBankEntries: (
    entries: Array<{
      date: string;
      companyName: string;
      bankAccountId: string;
      grossAmountCents: number;
      transportExpenseCents: number;
      foodExpenseCents: number;
      otherExpenseCents: number;
      notes: string;
    }>
  ) => Promise<number>;
  onRestoreBackup: (items: {
    companiesToAdd: Company[];
    bankAccountsToAdd: BankAccount[];
    recordsToAdd: WorkRecord[];
    goalsToAdd: FinancialGoal[];
    skippedDuplicates: number;
  }) => Promise<void>;
}

function downloadTextFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  isCloudMode,
  firebaseAvailable,
  companies,
  bankAccounts,
  records,
  goals,
  onUpdateProfileName,
  onGoogleSignIn,
  onSignOut,
  onCreateBankAccount,
  onDeleteBankAccount,
  onImportBankEntries,
  onRestoreBackup,
}) => {
  const [nameInput, setNameInput] = useState(profile.name);
  const [savingName, setSavingName] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  // Bank Account form
  const [selectedBankCode, setSelectedBankCode] = useState('260');
  const [accountNickname, setAccountNickname] = useState('');
  const [accountType, setAccountType] = useState<BankAccountType>('digital');
  const [initialBalanceText, setInitialBalanceText] = useState('0,00');
  const [initialBalanceCents, setInitialBalanceCents] = useState(0);
  const [savingAccount, setSavingAccount] = useState(false);

  // Bank Statement OFX/CSV Import
  const statementInputRef = useRef<HTMLInputElement>(null);
  const [parsedStatement, setParsedStatement] = useState<ParsedBankStatementEntry[] | null>(null);
  const [selectedStatementIds, setSelectedStatementIds] = useState<Set<string>>(new Set());
  const [importCompanyName, setImportCompanyName] = useState('Extrato Bancário');
  const [importBankAccountId, setImportBankAccountId] = useState('');

  // Monthly Report export month
  const [exportMonth, setExportMonth] = useState(getBrazilCurrentMonthISO());

  // Backup restore
  const restoreInputRef = useRef<HTMLInputElement>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    payload: BackupPayload;
    deduped: ReturnType<typeof deduplicateBackupForRestore>;
  } | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  // Legal / Info modals
  const [infoModal, setInfoModal] = useState<'about' | 'privacy' | 'terms' | null>(null);

  const bankAccountsWithBalance = useMemo(
    () =>
      bankAccounts.map((acc) => ({
        account: acc,
        currentBalanceCents: computeBankAccountCurrentBalanceCents(acc, records),
      })),
    [bankAccounts, records]
  );

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    setSavingName(true);
    try {
      await onUpdateProfileName(nameInput.trim());
      setStatusFeedback('Nome do perfil atualizado com sucesso.');
    } finally {
      setSavingName(false);
    }
  };

  const handleAddBankAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const bank = BRAZILIAN_BANKS.find((b) => b.code === selectedBankCode) ?? BRAZILIAN_BANKS[0];
    const cleanNick = accountNickname.trim() || bank.shortName;
    setSavingAccount(true);
    try {
      await onCreateBankAccount({
        bankCode: bank.code,
        bankName: bank.shortName,
        nickname: cleanNick,
        accountType,
        initialBalanceCents,
        status: 'active',
      });
      setAccountNickname('');
      setInitialBalanceText('0,00');
      setInitialBalanceCents(0);
      setStatusFeedback(`Conta "${cleanNick}" adicionada.`);
    } finally {
      setSavingAccount(false);
    }
  };

  const handleStatementFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const parsed = parseBankStatementFile(text, file.name);
    if (parsed.length === 0) {
      setStatusFeedback('Não foram encontradas movimentações válidas neste extrato OFX/CSV.');
      return;
    }
    setParsedStatement(parsed);
    setSelectedStatementIds(new Set(parsed.map((p) => p.id)));
    if (!importBankAccountId && bankAccounts[0]) {
      setImportBankAccountId(bankAccounts[0].id);
    }
  };

  const handleConfirmStatementImport = async () => {
    if (!parsedStatement) return;
    const chosen = parsedStatement.filter((p) => selectedStatementIds.has(p.id));
    if (chosen.length === 0) return;

    const toImport = chosen.map((entry) => {
      const absVal = Math.abs(entry.amountCents);
      return {
        date: entry.date,
        companyName: importCompanyName.trim() || 'Extrato Bancário',
        bankAccountId: importBankAccountId,
        grossAmountCents: entry.amountCents > 0 ? absVal : 0,
        transportExpenseCents: entry.suggestedCategory === 'transport' ? absVal : 0,
        foodExpenseCents: entry.suggestedCategory === 'food' ? absVal : 0,
        otherExpenseCents: entry.suggestedCategory === 'other' ? absVal : 0,
        notes: `Importado de extrato: ${entry.description}`,
      };
    });

    const count = await onImportBankEntries(toImport);
    setParsedStatement(null);
    setStatusFeedback(`${count} lançamento(s) do extrato bancário importado(s) para o MOVA.`);
  };

  const handleExportCSV = () => {
    const csv = generateRecordsCSV(records);
    downloadTextFile(csv, `mova_registros_${getBrazilCurrentMonthISO()}.csv`, 'text/csv;charset=utf-8');
    setStatusFeedback('Arquivo CSV de registros exportado.');
  };

  const handleExportMonthlyReport = () => {
    const csv = generateMonthlyReportCSV(exportMonth, records);
    downloadTextFile(csv, `mova_relatorio_${exportMonth}.csv`, 'text/csv;charset=utf-8');
    setStatusFeedback(`Relatório mensal de ${exportMonth} exportado.`);
  };

  const handleDownloadBackup = () => {
    const payload = createBackupPayload({
      companies,
      bankAccounts,
      records,
      goals,
    });
    downloadTextFile(
      JSON.stringify(payload, null, 2),
      `mova_backup_${getBrazilCurrentMonthISO()}.json`,
      'application/json;charset=utf-8'
    );
    setStatusFeedback('Backup completo em JSON gerado com sucesso.');
  };

  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setRestoreError(null);
    if (!file) return;

    const text = await file.text();
    const validation = validateBackupJSON(text);
    if (!validation.valid || !validation.payload) {
      setRestoreError(validation.error ?? 'Arquivo de backup inválido.');
      return;
    }

    const deduped = deduplicateBackupForRestore(
      { companies, bankAccounts, records, goals },
      validation.payload,
      profile.uid
    );
    setPendingRestore({ payload: validation.payload, deduped });
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    await onRestoreBackup(pendingRestore.deduped);
    const addedCount =
      pendingRestore.deduped.recordsToAdd.length +
      pendingRestore.deduped.companiesToAdd.length +
      pendingRestore.deduped.goalsToAdd.length +
      pendingRestore.deduped.bankAccountsToAdd.length;
    setStatusFeedback(
      `Restauração concluída: ${addedCount} item(ns) adicionado(s), ${pendingRestore.deduped.skippedDuplicates} duplicado(s) ignorado(s).`
    );
    setPendingRestore(null);
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl sm:text-2xl font-bold text-[#172B45]">
          Configurações
        </h1>
        <p className="text-xs sm:text-sm text-[#718096]">
          Perfil, contas bancárias, preferências, segurança, exportação e backup
        </p>
      </header>

      {statusFeedback && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-[#20B56B]/12 border border-[#20B56B]/30 text-sm text-[#172B45] flex items-center justify-between gap-3"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-[#20B56B] shrink-0" />
            <span>{statusFeedback}</span>
          </span>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            className="text-xs font-bold text-[#0B2D5B] hover:underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* 1. Profile & Cloud Sync */}
      <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
            PERFIL E ARMAZENAMENTO
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#172B45]">
            {isCloudMode ? (
              <>
                <Cloud className="w-4 h-4 text-[#20B56B]" />
                <span>Sincronizado na nuvem (Firebase)</span>
              </>
            ) : (
              <>
                <HardDrive className="w-4 h-4 text-[#0B2D5B]" />
                <span>Armazenamento local neste navegador</span>
              </>
            )}
          </span>
        </div>

        <form onSubmit={handleSaveName} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="profile-name" className="block text-sm font-semibold text-[#172B45] mb-1.5">
              Nome
            </label>
            <div className="flex gap-2">
              <input
                id="profile-name"
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={120}
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45]"
              />
              <button
                type="submit"
                disabled={savingName}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B2D5B] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {savingName ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="profile-email" className="block text-sm font-semibold text-[#172B45] mb-1.5">
              E-mail
            </label>
            <input
              id="profile-email"
              type="text"
              readOnly
              value={profile.email}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#718096]"
            />
          </div>
        </form>

        {!isCloudMode && firebaseAvailable && (
          <div className="p-4 rounded-xl bg-[#F3F6FA] border border-[#E6ECF4] flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-[#172B45] max-w-xl">
              Você está utilizando o armazenamento local. Entre com sua conta Google para salvar seus dados na nuvem com isolamento por usuário.
            </p>
            <button
              type="button"
              onClick={onGoogleSignIn}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0B2D5B] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Conectar conta Google
            </button>
          </div>
        )}
      </section>

      {/* 2. Brazilian Bank Accounts & Statement Integration */}
      <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
            CONTAS BANCÁRIAS E CONCILIAÇÃO
          </h2>
          <p className="text-xs sm:text-sm text-[#718096] mt-1">
            Cadastre suas principais contas bancárias brasileiras para vincular recebimentos e importar extratos reais em OFX ou CSV.
          </p>
        </div>

        <form onSubmit={handleAddBankAccount} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="bank-select" className="block text-xs font-semibold text-[#172B45] mb-1">
              Instituição bancária
            </label>
            <select
              id="bank-select"
              value={selectedBankCode}
              onChange={(e) => setSelectedBankCode(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45]"
            >
              {BRAZILIAN_BANKS.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code !== '000' ? `${b.code} — ${b.shortName}` : b.shortName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="bank-nickname" className="block text-xs font-semibold text-[#172B45] mb-1">
              Apelido da conta
            </label>
            <input
              id="bank-nickname"
              type="text"
              maxLength={80}
              value={accountNickname}
              onChange={(e) => setAccountNickname(e.target.value)}
              placeholder="Ex.: Conta Principal"
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45]"
            />
          </div>

          <div>
            <label htmlFor="bank-type" className="block text-xs font-semibold text-[#172B45] mb-1">
              Tipo
            </label>
            <select
              id="bank-type"
              value={accountType}
              onChange={(e) => setAccountType(e.target.value as BankAccountType)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm text-[#172B45]"
            >
              <option value="digital">Conta Digital</option>
              <option value="corrente">Conta Corrente</option>
              <option value="poupanca">Poupança</option>
              <option value="carteira">Carteira / Dinheiro</option>
            </select>
          </div>

          <div>
            <label htmlFor="bank-initial-balance" className="block text-xs font-semibold text-[#172B45] mb-1">
              Saldo inicial (R$)
            </label>
            <div className="flex gap-2">
              <input
                id="bank-initial-balance"
                type="text"
                inputMode="numeric"
                value={initialBalanceText}
                onChange={(e) => {
                  const masked = applyBRLMask(e.target.value);
                  setInitialBalanceText(masked.text);
                  setInitialBalanceCents(masked.cents);
                }}
                className="flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm font-semibold text-[#172B45] tabular-nums"
              />
              <button
                type="submit"
                disabled={savingAccount}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0B2D5B] text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Adicionar</span>
              </button>
            </div>
          </div>
        </form>

        {bankAccountsWithBalance.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {bankAccountsWithBalance.map(({ account, currentBalanceCents }) => (
              <div
                key={account.id}
                className="p-4 rounded-xl bg-[#F3F6FA] border border-[#E6ECF4] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#718096]">
                    <Landmark className="w-3.5 h-3.5 text-[#0B2D5B]" />
                    <span>{account.bankName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{account.accountType}</span>
                  </div>
                  <p className="mt-0.5 text-sm font-bold text-[#172B45] truncate">
                    {account.nickname}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right tabular-nums">
                    <span className="text-[11px] text-[#718096] block">Saldo consolidado</span>
                    <span
                      className={`text-sm font-bold ${
                        currentBalanceCents >= 0 ? 'text-[#20B56B]' : 'text-[#DC5555]'
                      }`}
                    >
                      {formatBRL(currentBalanceCents)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteBankAccount(account.id)}
                    aria-label={`Remover conta ${account.nickname}`}
                    className="min-h-[38px] min-w-[38px] rounded-lg text-[#DC5555] hover:bg-[#DC5555]/10 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="pt-3 border-t border-[#E6ECF4] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#718096]">
            Importe extratos exportados do Nubank, Itaú, Inter, BB, Bradesco ou Santander (<strong className="text-[#172B45]">.OFX</strong> ou <strong className="text-[#172B45]">.CSV</strong>).
          </div>
          <input
            ref={statementInputRef}
            type="file"
            accept=".ofx,.csv,text/csv"
            onChange={handleStatementFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => statementInputRef.current?.click()}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F3F6FA] hover:bg-[#E6ECF4] border border-[#E6ECF4] text-[#0B2D5B] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Importar extrato bancário (OFX/CSV)</span>
          </button>
        </div>
      </section>

      {/* 3. Preferences */}
      <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6 space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
          PREFERÊNCIAS REGIONAIS
        </h2>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div>
            <dt className="text-xs text-[#718096]">Idioma</dt>
            <dd className="mt-1 font-semibold text-[#172B45]">Português do Brasil</dd>
          </div>
          <div>
            <dt className="text-xs text-[#718096]">Moeda</dt>
            <dd className="mt-1 font-semibold text-[#172B45]">Real brasileiro (BRL)</dd>
          </div>
          <div>
            <dt className="text-xs text-[#718096]">Formato de data</dt>
            <dd className="mt-1 font-semibold text-[#172B45] tabular-nums">DD/MM/AAAA</dd>
          </div>
          <div>
            <dt className="text-xs text-[#718096]">Fuso horário</dt>
            <dd className="mt-1 font-semibold text-[#172B45]">America/Sao_Paulo</dd>
          </div>
        </dl>
      </section>

      {/* 4. Data Export & Backup */}
      <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6 space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
          DADOS, EXPORTAÇÃO E BACKUP
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[#F3F6FA] border border-[#E6ECF4] space-y-3">
            <h3 className="text-sm font-bold text-[#172B45]">Exportação CSV</h3>
            <p className="text-xs text-[#718096]">
              Exporte todos os registros ou gere um relatório mensal organizado para planilhas.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportCSV}
                disabled={records.length === 0}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0B2D5B] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Exportar registros CSV</span>
              </button>
            </div>

            <div className="pt-2 border-t border-[#E6ECF4] flex flex-wrap items-center gap-2">
              <input
                type="month"
                aria-label="Mês para exportação de relatório"
                value={exportMonth}
                onChange={(e) => setExportMonth(e.target.value)}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#E6ECF4] bg-white text-xs font-semibold text-[#172B45]"
              />
              <button
                type="button"
                onClick={handleExportMonthlyReport}
                className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-white border border-[#E6ECF4] hover:bg-[#E6ECF4]/50 text-[#0B2D5B] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar relatório mensal</span>
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F3F6FA] border border-[#E6ECF4] space-y-3">
            <h3 className="text-sm font-bold text-[#172B45]">Backup e Restauração</h3>
            <p className="text-xs text-[#718096]">
              Salve uma cópia completa em JSON e restaure em outro dispositivo evitando registros duplicados.
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0B2D5B] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Fazer backup (JSON)</span>
              </button>

              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#E6ECF4] hover:bg-[#E6ECF4]/50 text-[#172B45] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Restaurar backup</span>
              </button>
            </div>

            {restoreError && (
              <p role="alert" className="text-xs font-medium text-[#DC5555]">
                {restoreError}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 5. Security */}
      <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6 space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
          SEGURANÇA E SESSÃO
        </h2>

        <div className="flex items-start gap-3 text-sm text-[#718096]">
          <Shield className="w-5 h-5 text-[#0B2D5B] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-[#172B45] font-semibold">
              {isCloudMode
                ? 'Autenticação gerenciada via Conta Google (Firebase Authentication)'
                : 'Sessão local sem credenciais na nuvem'}
            </p>
            <p className="text-xs leading-relaxed">
              {isCloudMode
                ? 'Sua senha e verificação em duas etapas são protegidas diretamente pela sua Conta Google. Para alterar sua senha, acesse as configurações de segurança da sua Conta Google.'
                : 'Conecte sua Conta Google acima para proteger seus dados com autenticação e regras de isolamento no Cloud Firestore.'}
            </p>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#DC5555]/10 hover:bg-[#DC5555]/20 text-[#DC5555] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Encerrar sessão</span>
          </button>
        </div>
      </section>

      {/* 6. About MOVA */}
      <section className="bg-white border border-[#E6ECF4] rounded-2xl p-5 sm:p-6 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#718096]">
          APLICATIVO
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
          <div>
            <p className="font-bold text-[#0B2D5B]">MOVA — Cada ganho conta.</p>
            <p className="text-xs text-[#718096]">Versão 1.0.0</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#0B2D5B]">
            <button type="button" onClick={() => setInfoModal('about')} className="hover:underline cursor-pointer">
              Sobre o MOVA
            </button>
            <button type="button" onClick={() => setInfoModal('privacy')} className="hover:underline cursor-pointer">
              Política de privacidade
            </button>
            <button type="button" onClick={() => setInfoModal('terms')} className="hover:underline cursor-pointer">
              Termos de uso
            </button>
          </div>
        </div>
      </section>

      {/* Pending Restore Confirmation Modal */}
      {pendingRestore && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-[#172B45]/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6ECF4] rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#172B45]">Confirmar restauração de backup</h2>
            <p className="text-sm text-[#718096]">
              Arquivo validado com sucesso (exportado em {formatDateBR(pendingRestore.payload.exportedAt.slice(0, 10))}).
            </p>
            <ul className="text-sm text-[#172B45] space-y-1 bg-[#F3F6FA] p-3.5 rounded-xl border border-[#E6ECF4] tabular-nums">
              <li>Empresas novas: <strong>{pendingRestore.deduped.companiesToAdd.length}</strong></li>
              <li>Contas bancárias novas: <strong>{pendingRestore.deduped.bankAccountsToAdd.length}</strong></li>
              <li>Registros novos: <strong>{pendingRestore.deduped.recordsToAdd.length}</strong></li>
              <li>Metas novas: <strong>{pendingRestore.deduped.goalsToAdd.length}</strong></li>
              <li className="text-[#718096]">Duplicados ignorados: {pendingRestore.deduped.skippedDuplicates}</li>
            </ul>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#F3F6FA] text-sm font-semibold text-[#172B45] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B2D5B] text-white text-sm font-semibold cursor-pointer"
              >
                Confirmar restauração
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bank Statement Import Preview Modal */}
      {parsedStatement && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-[#172B45]/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6ECF4] rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#172B45]">
                  Conciliar extrato bancário ({parsedStatement.length} itens)
                </h2>
                <p className="text-xs text-[#718096]">
                  Selecione os lançamentos que deseja importar para seus registros MOVA
                </p>
              </div>
              <button
                type="button"
                onClick={() => setParsedStatement(null)}
                aria-label="Fechar importação"
                className="min-h-[38px] min-w-[38px] rounded-xl bg-[#F3F6FA] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#172B45] mb-1">
                  Empresa padrão dos lançamentos
                </label>
                <input
                  type="text"
                  value={importCompanyName}
                  onChange={(e) => setImportCompanyName(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#172B45] mb-1">
                  Conta bancária vinculada
                </label>
                <select
                  value={importBankAccountId}
                  onChange={(e) => setImportBankAccountId(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E6ECF4] bg-[#F3F6FA] text-sm"
                >
                  <option value="">Sem conta vinculada</option>
                  {bankAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nickname} ({a.bankName})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#E6ECF4] border border-[#E6ECF4] rounded-xl">
              {parsedStatement.map((item) => {
                const checked = selectedStatementIds.has(item.id);
                return (
                  <label
                    key={item.id}
                    className="flex items-center justify-between gap-3 p-3 hover:bg-[#F3F6FA] cursor-pointer text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setSelectedStatementIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(item.id)) next.delete(item.id);
                            else next.add(item.id);
                            return next;
                          });
                        }}
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-[#172B45] truncate">{item.description}</p>
                        <p className="text-[#718096] tabular-nums">{formatDateBR(item.date)}</p>
                      </div>
                    </div>
                    <span
                      className={`font-bold tabular-nums shrink-0 ${
                        item.amountCents >= 0 ? 'text-[#20B56B]' : 'text-[#DC5555]'
                      }`}
                    >
                      {formatBRL(item.amountCents)}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setParsedStatement(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#F3F6FA] text-sm font-semibold text-[#172B45] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmStatementImport}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B2D5B] text-white text-sm font-semibold cursor-pointer"
              >
                Importar ({selectedStatementIds.size})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* App Info / Privacy / Terms Modal */}
      {infoModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-[#172B45]/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6ECF4] rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#172B45]">
                {infoModal === 'about'
                  ? 'Sobre o MOVA'
                  : infoModal === 'privacy'
                  ? 'Política de Privacidade'
                  : 'Termos de Uso'}
              </h2>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                aria-label="Fechar janela"
                className="min-h-[38px] min-w-[38px] rounded-xl bg-[#F3F6FA] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm text-[#718096] space-y-2.5 leading-relaxed">
              {infoModal === 'about' && (
                <p>
                  O MOVA é um sistema de gestão financeira pessoal desenvolvido para registrar recebimentos de trabalhos, despesas por categoria, horários trabalhados, produtividade real por hora e desempenho por empresa. Cada ganho conta.
                </p>
              )}
              {infoModal === 'privacy' && (
                <p>
                  Seus dados financeiros pertencem exclusivamente à sua conta. Quando autenticado via Google, os registros são armazenados no Cloud Firestore com regras de isolamento por usuário. No modo local, os dados permanecem apenas no navegador do dispositivo.
                </p>
              )}
              {infoModal === 'terms' && (
                <p>
                  O MOVA fornece ferramentas de organização financeira pessoal com precisão em centavos. Recomenda-se manter cópias periódicas de backup em JSON ou CSV para sua segurança adicional.
                </p>
              )}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0B2D5B] text-white text-sm font-semibold cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

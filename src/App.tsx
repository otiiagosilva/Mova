import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardList,
  Home,
  PlusCircle,
  Settings,
  Target,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { CompaniesView } from './components/CompaniesView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GoalsView } from './components/GoalsView';
import { HistoryView } from './components/HistoryView';
import { MovaLogo } from './components/MovaLogo';
import { RecordFormView } from './components/RecordFormView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { SplashScreen } from './components/SplashScreen';
import { auth, googleProvider, isFirebaseConfigured } from './lib/firebase';
import {
  cloudBatchRestore,
  cloudCreateBankAccount,
  cloudCreateCompany,
  cloudDeleteBankAccount,
  cloudDeleteCompany,
  cloudDeleteGoal,
  cloudDeleteRecord,
  cloudSaveGoal,
  cloudSaveRecord,
  cloudUpdateCompany,
  createDefaultLocalProfile,
  ensureCloudUserProfile,
  generateValidId,
  loadLocalWorkspace,
  saveLocalWorkspace,
  subscribeUserWorkspace,
  updateCloudUserProfileName,
} from './services/dataService';
import {
  AppRoute,
  BankAccount,
  Company,
  DateRange,
  FinancialGoal,
  PeriodPreset,
  ReportSubTab,
  UserProfile,
  WorkRecord,
} from './types/mova';
import { getBrazilTodayISO } from './utils/time';

const LOCAL_SESSION_FLAG = 'mova_local_mode_active';

function MovaAppInner() {
  const isAutostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [showSplash, setShowSplash] = useState(!isAutostart);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [localMode, setLocalMode] = useState<boolean>(() => {
    if (isAutostart) return true;
    try {
      return localStorage.getItem(LOCAL_SESSION_FLAG) === '1';
    } catch {
      return false;
    }
  });
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile>(createDefaultLocalProfile);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [records, setRecords] = useState<WorkRecord[]>([]);
  const [goals, setGoals] = useState<FinancialGoal[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  // Navigation & Shared Filter State
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [reportSubTab, setReportSubTab] = useState<ReportSubTab>('weekly');
  const [editingRecord, setEditingRecord] = useState<WorkRecord | null>(null);
  const [historyCompanyFilter, setHistoryCompanyFilter] = useState<string | undefined>(undefined);

  const todayISO = getBrazilTodayISO();
  const [dashboardPreset, setDashboardPreset] = useState<PeriodPreset>('this_month');
  const [dashboardCustomRange, setDashboardCustomRange] = useState<DateRange>({
    startDate: todayISO.slice(0, 8) + '01',
    endDate: todayISO,
  });

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 4000);
  }, []);

  // Auth listener
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load either Cloud Firestore or Local Storage workspace
  useEffect(() => {
    if (!authReady) return;

    if (firebaseUser && firebaseUser.emailVerified) {
      let unsubWorkspace: (() => void) | undefined;
      let cancelled = false;
      setDataLoading(true);

      ensureCloudUserProfile(
        firebaseUser.uid,
        firebaseUser.displayName ?? 'Usuário MOVA',
        firebaseUser.email ?? 'usuario@mova.app'
      )
        .then((loadedProfile) => {
          if (cancelled) return;
          setProfile(loadedProfile);
          unsubWorkspace = subscribeUserWorkspace(firebaseUser.uid, {
            onCompanies: setCompanies,
            onBankAccounts: setBankAccounts,
            onRecords: setRecords,
            onGoals: setGoals,
            onError: (err) => {
              console.error(err);
            },
          });
          setDataLoading(false);
        })
        .catch((err) => {
          console.error(err);
          setDataLoading(false);
        });

      return () => {
        cancelled = true;
        unsubWorkspace?.();
      };
    }

    if (localMode) {
      const local = loadLocalWorkspace();
      setProfile(local.profile);
      setCompanies(local.companies);
      setBankAccounts(local.bankAccounts);
      setRecords(local.records);
      setGoals(local.goals);
      setDataLoading(false);
    } else {
      setDataLoading(false);
    }
  }, [authReady, firebaseUser, localMode]);

  const isCloudMode = Boolean(firebaseUser && firebaseUser.emailVerified);

  // Persist local state helper
  const commitLocal = useCallback(
    (next: {
      profile?: UserProfile;
      companies?: Company[];
      bankAccounts?: BankAccount[];
      records?: WorkRecord[];
      goals?: FinancialGoal[];
    }) => {
      const merged = {
        profile: next.profile ?? profile,
        companies: next.companies ?? companies,
        bankAccounts: next.bankAccounts ?? bankAccounts,
        records: next.records ?? records,
        goals: next.goals ?? goals,
      };
      saveLocalWorkspace(merged);
    },
    [profile, companies, bankAccounts, records, goals]
  );

  // Auth Actions
  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      try {
        localStorage.removeItem(LOCAL_SESSION_FLAG);
      } catch {
        // ignore
      }
      setLocalMode(false);
      showToast('Sessão conectada com sucesso.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao autenticar com o Google.';
      setAuthError(
        msg.includes('popup-closed-by-user')
          ? 'Login cancelado antes da conclusão.'
          : 'Não foi possível concluir o login com Google. Tente novamente ou utilize o armazenamento local.'
      );
    }
  };

  const handleContinueLocal = () => {
    try {
      localStorage.setItem(LOCAL_SESSION_FLAG, '1');
    } catch {
      // ignore
    }
    setLocalMode(true);
    setAuthError(null);
  };

  const handleSignOut = async () => {
    if (isCloudMode) {
      await signOut(auth);
    }
    try {
      localStorage.removeItem(LOCAL_SESSION_FLAG);
    } catch {
      // ignore
    }
    setLocalMode(false);
    setRoute('dashboard');
  };

  // Profile
  const handleUpdateProfileName = async (name: string) => {
    if (isCloudMode) {
      await updateCloudUserProfileName(profile.uid, name);
      setProfile((prev) => ({ ...prev, name }));
    } else {
      const updated = { ...profile, name };
      setProfile(updated);
      commitLocal({ profile: updated });
    }
  };

  // Companies
  const handleCreateCompany = async (name: string): Promise<Company> => {
    const newCompany: Company = {
      id: generateValidId('comp'),
      ownerId: profile.uid,
      name: name.trim().slice(0, 120),
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    if (isCloudMode) {
      await cloudCreateCompany(newCompany);
    } else {
      const next = [...companies, newCompany];
      setCompanies(next);
      commitLocal({ companies: next });
    }
    showToast(`Empresa "${newCompany.name}" cadastrada.`);
    return newCompany;
  };

  const handleUpdateCompany = async (
    id: string,
    updates: { name?: string; status?: Company['status'] }
  ) => {
    if (isCloudMode) {
      await cloudUpdateCompany(id, updates, records);
    } else {
      const nextCompanies = companies.map((c) =>
        c.id === id
          ? {
              ...c,
              ...updates,
              updatedAt: new Date().toISOString(),
            }
          : c
      );
      const nextRecords =
        updates.name !== undefined
          ? records.map((r) =>
              r.companyId === id ? { ...r, companyName: updates.name!.trim() } : r
            )
          : records;
      setCompanies(nextCompanies);
      setRecords(nextRecords);
      commitLocal({ companies: nextCompanies, records: nextRecords });
    }
    showToast('Empresa atualizada.');
  };

  const handleDeleteCompany = async (id: string) => {
    if (isCloudMode) {
      await cloudDeleteCompany(id);
    } else {
      const next = companies.filter((c) => c.id !== id);
      setCompanies(next);
      commitLocal({ companies: next });
    }
  };

  // Bank Accounts
  const handleCreateBankAccount = async (
    payload: Omit<BankAccount, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => {
    const newAcc: BankAccount = {
      ...payload,
      id: generateValidId('acc'),
      ownerId: profile.uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    if (isCloudMode) {
      await cloudCreateBankAccount(newAcc);
    } else {
      const next = [...bankAccounts, newAcc];
      setBankAccounts(next);
      commitLocal({ bankAccounts: next });
    }
  };

  const handleDeleteBankAccount = async (id: string) => {
    if (isCloudMode) {
      await cloudDeleteBankAccount(id);
    } else {
      const next = bankAccounts.filter((a) => a.id !== id);
      setBankAccounts(next);
      commitLocal({ bankAccounts: next });
    }
    showToast('Conta bancária removida.');
  };

  const handleImportBankEntries = async (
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
  ): Promise<number> => {
    if (entries.length === 0) return 0;

    // Ensure target company exists
    const targetName = entries[0].companyName;
    let targetCompany = companies.find(
      (c) => c.name.trim().toLowerCase() === targetName.trim().toLowerCase()
    );
    const newCompanies: Company[] = [];
    if (!targetCompany) {
      targetCompany = {
        id: generateValidId('comp'),
        ownerId: profile.uid,
        name: targetName,
        status: 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      newCompanies.push(targetCompany);
    }

    const newRecords: WorkRecord[] = entries.map((e) => ({
      id: generateValidId('rec'),
      ownerId: profile.uid,
      companyId: targetCompany!.id,
      companyName: targetCompany!.name,
      bankAccountId: e.bankAccountId || undefined,
      date: e.date,
      unpaidBreakMinutes: 0,
      grossAmountCents: e.grossAmountCents,
      transportExpenseCents: e.transportExpenseCents,
      foodExpenseCents: e.foodExpenseCents,
      otherExpenseCents: e.otherExpenseCents,
      notes: e.notes.slice(0, 500),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));

    if (isCloudMode) {
      await cloudBatchRestore({
        companies: newCompanies,
        bankAccounts: [],
        records: newRecords,
        goals: [],
      });
    } else {
      const nextCompanies = [...companies, ...newCompanies];
      const nextRecords = [...records, ...newRecords];
      setCompanies(nextCompanies);
      setRecords(nextRecords);
      commitLocal({ companies: nextCompanies, records: nextRecords });
    }
    return newRecords.length;
  };

  // Work Records
  const handleSaveRecord = async (
    payload: Omit<WorkRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => {
    const isEdit = Boolean(editingId);
    const existing = editingId ? records.find((r) => r.id === editingId) : undefined;
    const fullRecord: WorkRecord = {
      ...payload,
      id: editingId ?? generateValidId('rec'),
      ownerId: profile.uid,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (isCloudMode) {
      await cloudSaveRecord(fullRecord, isEdit);
    } else {
      const next = isEdit
        ? records.map((r) => (r.id === fullRecord.id ? fullRecord : r))
        : [...records, fullRecord];
      setRecords(next);
      commitLocal({ records: next });
    }

    setEditingRecord(null);
    setRoute('dashboard');
    showToast(isEdit ? 'Registro atualizado com sucesso.' : 'Registro salvo com sucesso.');
  };

  const handleDeleteRecord = async (recordId: string) => {
    if (isCloudMode) {
      await cloudDeleteRecord(recordId);
    } else {
      const next = records.filter((r) => r.id !== recordId);
      setRecords(next);
      commitLocal({ records: next });
    }
    showToast('Registro excluído.');
  };

  // Goals
  const handleSaveGoal = async (
    payload: Omit<FinancialGoal, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => {
    const isEdit = Boolean(editingId);
    const existing = editingId ? goals.find((g) => g.id === editingId) : undefined;
    const fullGoal: FinancialGoal = {
      ...payload,
      id: editingId ?? generateValidId('goal'),
      ownerId: profile.uid,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (isCloudMode) {
      await cloudSaveGoal(fullGoal, isEdit);
    } else {
      const next = isEdit
        ? goals.map((g) => (g.id === fullGoal.id ? fullGoal : g))
        : [...goals, fullGoal];
      setGoals(next);
      commitLocal({ goals: next });
    }
    showToast(isEdit ? 'Meta atualizada com sucesso.' : 'Meta cadastrada com sucesso.');
  };

  const handleDeleteGoal = async (goalId: string) => {
    if (isCloudMode) {
      await cloudDeleteGoal(goalId);
    } else {
      const next = goals.filter((g) => g.id !== goalId);
      setGoals(next);
      commitLocal({ goals: next });
    }
    showToast('Meta excluída.');
  };

  // Backup Restore
  const handleRestoreBackup = async (items: {
    companiesToAdd: Company[];
    bankAccountsToAdd: BankAccount[];
    recordsToAdd: WorkRecord[];
    goalsToAdd: FinancialGoal[];
    skippedDuplicates: number;
  }) => {
    if (isCloudMode) {
      await cloudBatchRestore({
        companies: items.companiesToAdd,
        bankAccounts: items.bankAccountsToAdd,
        records: items.recordsToAdd,
        goals: items.goalsToAdd,
      });
    } else {
      const nextCompanies = [...companies, ...items.companiesToAdd];
      const nextAccounts = [...bankAccounts, ...items.bankAccountsToAdd];
      const nextRecords = [...records, ...items.recordsToAdd];
      const nextGoals = [...goals, ...items.goalsToAdd];
      setCompanies(nextCompanies);
      setBankAccounts(nextAccounts);
      setRecords(nextRecords);
      setGoals(nextGoals);
      commitLocal({
        companies: nextCompanies,
        bankAccounts: nextAccounts,
        records: nextRecords,
        goals: nextGoals,
      });
    }
  };

  const openNewRecord = () => {
    setEditingRecord(null);
    setRoute('register');
  };

  const openEditRecord = (rec: WorkRecord) => {
    setEditingRecord(rec);
    setRoute('register');
  };

  // Render splash first if active
  if (showSplash) {
    return <SplashScreen onComplete={() => setShowSplash(false)} />;
  }

  // Wait for auth state
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F3F6FA] flex items-center justify-center">
        <MovaLogo variant="dark" size="lg" />
      </div>
    );
  }

  // Auth gate if neither signed-in nor local mode
  if (!isCloudMode && !localMode) {
    return (
      <AuthScreen
        onGoogleSignIn={handleGoogleSignIn}
        onContinueLocal={handleContinueLocal}
        firebaseAvailable={isFirebaseConfigured}
        authError={authError}
      />
    );
  }

  const desktopNavItems: Array<{
    id: AppRoute;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: 'Início', icon: Home },
    { id: 'register', label: 'Registrar', icon: PlusCircle },
    { id: 'history', label: 'Histórico', icon: ClipboardList },
    { id: 'reports', label: 'Relatórios', icon: BarChart3 },
    { id: 'companies', label: 'Empresas', icon: Building2 },
    { id: 'goals', label: 'Metas', icon: Target },
    { id: 'settings', label: 'Configurações', icon: Settings },
  ];

  const mobileBottomNav: Array<{
    id: AppRoute;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: 'INÍCIO', icon: Home },
    { id: 'register', label: 'REGISTRAR', icon: PlusCircle },
    { id: 'history', label: 'HISTÓRICO', icon: ClipboardList },
    { id: 'reports', label: 'RELATÓRIOS', icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen bg-[#F3F6FA] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-64 lg:w-68 bg-white border-r border-[#E6ECF4] shrink-0 sticky top-0 h-screen">
        <div className="p-6 border-b border-[#E6ECF4]">
          <MovaLogo variant="dark" size="md" />
          <p className="mt-1.5 text-xs font-medium text-[#718096]">
            Cada ganho conta.
          </p>
        </div>

        <nav aria-label="Navegação principal" className="flex-1 p-4 space-y-1 overflow-y-auto">
          {desktopNavItems.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'register') {
                    openNewRecord();
                  } else {
                    setRoute(item.id);
                  }
                }}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B2D5B] text-white'
                    : 'text-[#718096] hover:text-[#172B45] hover:bg-[#F3F6FA]'
                }`}
              >
                <Icon className={`w-5 h-5 shrink-0 ${active ? 'text-[#20B56B]' : ''}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E6ECF4] text-xs text-[#718096]">
          <p className="font-semibold text-[#172B45] truncate">{profile.name}</p>
          <p className="truncate mt-0.5">
            {isCloudMode ? 'Sincronizado na nuvem' : 'Armazenamento local'}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Quick Access Strip for secondary destinations (Empresas, Metas, Configurações) */}
        <div className="md:hidden bg-white border-b border-[#E6ECF4] px-4 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setRoute('companies')}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                route === 'companies'
                  ? 'bg-[#0B2D5B] text-white'
                  : 'bg-[#F3F6FA] text-[#172B45]'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Empresas</span>
            </button>

            <button
              type="button"
              onClick={() => setRoute('goals')}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                route === 'goals'
                  ? 'bg-[#0B2D5B] text-white'
                  : 'bg-[#F3F6FA] text-[#172B45]'
              }`}
            >
              <Target className="w-3.5 h-3.5" />
              <span>Metas</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setRoute('settings')}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              route === 'settings'
                ? 'bg-[#0B2D5B] text-white'
                : 'bg-[#F3F6FA] text-[#172B45]'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Configurações</span>
          </button>
        </div>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10">
          {dataLoading ? (
            <div className="space-y-4 py-8">
              <div className="h-32 bg-white border border-[#E6ECF4] rounded-2xl animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="h-24 bg-white border border-[#E6ECF4] rounded-2xl animate-pulse" />
                <div className="h-24 bg-white border border-[#E6ECF4] rounded-2xl animate-pulse" />
              </div>
            </div>
          ) : (
            <>
              {route === 'dashboard' && (
                <DashboardView
                  profile={profile}
                  records={records}
                  companies={companies}
                  periodPreset={dashboardPreset}
                  onPeriodPresetChange={setDashboardPreset}
                  customRange={dashboardCustomRange}
                  onCustomRangeChange={setDashboardCustomRange}
                  onOpenNewRecord={openNewRecord}
                  onOpenHistory={() => setRoute('history')}
                  onOpenSettings={() => setRoute('settings')}
                  onSelectRecordForEdit={openEditRecord}
                />
              )}

              {route === 'register' && (
                <RecordFormView
                  companies={companies}
                  bankAccounts={bankAccounts}
                  editingRecord={editingRecord}
                  onCreateCompanyInline={handleCreateCompany}
                  onSaveRecord={handleSaveRecord}
                  onCancel={() => {
                    setEditingRecord(null);
                    setRoute('dashboard');
                  }}
                />
              )}

              {route === 'history' && (
                <HistoryView
                  records={records}
                  companies={companies}
                  initialCompanyFilter={historyCompanyFilter}
                  onClearInitialCompanyFilter={() => setHistoryCompanyFilter(undefined)}
                  onEditRecord={openEditRecord}
                  onDeleteRecord={handleDeleteRecord}
                  onNewRecord={openNewRecord}
                />
              )}

              {route === 'reports' && (
                <ReportsView
                  records={records}
                  companies={companies}
                  activeSubTab={reportSubTab}
                  onSubTabChange={setReportSubTab}
                />
              )}

              {route === 'companies' && (
                <CompaniesView
                  companies={companies}
                  records={records}
                  onCreateCompany={handleCreateCompany}
                  onUpdateCompany={handleUpdateCompany}
                  onDeleteCompany={handleDeleteCompany}
                  onViewCompanyHistory={(companyId) => {
                    setHistoryCompanyFilter(companyId);
                    setRoute('history');
                  }}
                />
              )}

              {route === 'goals' && (
                <GoalsView
                  goals={goals}
                  records={records}
                  onSaveGoal={handleSaveGoal}
                  onDeleteGoal={handleDeleteGoal}
                />
              )}

              {route === 'settings' && (
                <SettingsView
                  profile={profile}
                  isCloudMode={isCloudMode}
                  firebaseAvailable={isFirebaseConfigured}
                  companies={companies}
                  bankAccounts={bankAccounts}
                  records={records}
                  goals={goals}
                  onUpdateProfileName={handleUpdateProfileName}
                  onGoogleSignIn={handleGoogleSignIn}
                  onSignOut={handleSignOut}
                  onCreateBankAccount={handleCreateBankAccount}
                  onDeleteBankAccount={handleDeleteBankAccount}
                  onImportBankEntries={handleImportBankEntries}
                  onRestoreBackup={handleRestoreBackup}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Fixed Mobile Bottom Navigation (4 items, compact height <= 15% viewport) */}
      <nav
        aria-label="Navegação inferior"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-[#E6ECF4] grid grid-cols-4 items-center px-1"
      >
        {mobileBottomNav.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'register') {
                  openNewRecord();
                } else {
                  setRoute(item.id);
                }
              }}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors cursor-pointer ${
                active ? 'text-[#0B2D5B]' : 'text-[#718096]'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'text-[#20B56B]' : 'text-[#718096]'}`} />
              <span className="text-[10px] font-bold tracking-wider leading-none">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Non-blocking Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto md:max-w-sm z-50 bg-[#0B2D5B] text-white px-4 py-3 rounded-xl flex items-center justify-between gap-3 border border-white/10"
        >
          <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium">
            <CheckCircle2 className="w-4 h-4 text-[#20B56B] shrink-0" />
            <span>{toast}</span>
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Fechar notificação"
            className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MovaAppInner />
    </ErrorBoundary>
  );
}

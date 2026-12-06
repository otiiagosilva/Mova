import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BankAccount,
  Company,
  FinancialGoal,
  UserProfile,
  WorkRecord,
} from '../types/mova';

const LOCAL_STORAGE_KEY = 'mova_local_workspace_v1';

export interface LocalWorkspaceState {
  profile: UserProfile;
  companies: Company[];
  bankAccounts: BankAccount[];
  records: WorkRecord[];
  goals: FinancialGoal[];
}

export function generateValidId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

function timestampToIso(val: unknown): string | undefined {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return undefined;
}

export function loadLocalWorkspace(): LocalWorkspaceState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalWorkspaceState>;
      return {
        profile: parsed.profile ?? createDefaultLocalProfile(),
        companies: Array.isArray(parsed.companies) ? parsed.companies : [],
        bankAccounts: Array.isArray(parsed.bankAccounts) ? parsed.bankAccounts : [],
        records: Array.isArray(parsed.records) ? parsed.records : [],
        goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      };
    }
  } catch {
    // Fallback to clean empty workspace
  }
  return {
    profile: createDefaultLocalProfile(),
    companies: [],
    bankAccounts: [],
    records: [],
    goals: [],
  };
}

export function saveLocalWorkspace(state: LocalWorkspaceState): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Erro ao salvar dados locais:', err);
  }
}

export function clearLocalWorkspace(): void {
  try {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function createDefaultLocalProfile(): UserProfile {
  return {
    uid: 'local-user',
    name: 'Usuário MOVA',
    email: 'modo.local@mova.app',
    language: 'pt-BR',
    currency: 'BRL',
    dateFormat: 'DD/MM/YYYY',
    timezone: 'America/Sao_Paulo',
  };
}

// --- Firestore Profile ---
export async function ensureCloudUserProfile(
  uid: string,
  name: string,
  email: string
): Promise<UserProfile> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: String(data.uid),
        name: String(data.name),
        email: String(data.email),
        language: 'pt-BR',
        currency: 'BRL',
        dateFormat: 'DD/MM/YYYY',
        timezone: 'America/Sao_Paulo',
        createdAt: timestampToIso(data.createdAt),
        updatedAt: timestampToIso(data.updatedAt),
      };
    }
    const cleanName = (name || 'Usuário MOVA').trim().slice(0, 120) || 'Usuário MOVA';
    const cleanEmail = (email || 'usuario@mova.app').trim().slice(0, 180);
    await setDoc(ref, {
      uid,
      name: cleanName,
      email: cleanEmail,
      language: 'pt-BR',
      currency: 'BRL',
      dateFormat: 'DD/MM/YYYY',
      timezone: 'America/Sao_Paulo',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      uid,
      name: cleanName,
      email: cleanEmail,
      language: 'pt-BR',
      currency: 'BRL',
      dateFormat: 'DD/MM/YYYY',
      timezone: 'America/Sao_Paulo',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateCloudUserProfileName(
  uid: string,
  name: string
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: name.trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Firestore Real-Time Subscriptions ---
export function subscribeUserWorkspace(
  uid: string,
  callbacks: {
    onCompanies: (items: Company[]) => void;
    onBankAccounts: (items: BankAccount[]) => void;
    onRecords: (items: WorkRecord[]) => void;
    onGoals: (items: FinancialGoal[]) => void;
    onError: (err: Error) => void;
  }
): () => void {
  const unsubCompanies = onSnapshot(
    query(collection(db, 'companies'), where('ownerId', '==', uid)),
    (snap) => {
      const items: Company[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId),
          name: String(data.name),
          status: data.status === 'inactive' ? 'inactive' : 'active',
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      });
      callbacks.onCompanies(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'companies');
      } catch (wrapped) {
        callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const unsubAccounts = onSnapshot(
    query(collection(db, 'bankAccounts'), where('ownerId', '==', uid)),
    (snap) => {
      const items: BankAccount[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId),
          bankCode: String(data.bankCode),
          bankName: String(data.bankName),
          nickname: String(data.nickname),
          accountType: data.accountType,
          initialBalanceCents: Number(data.initialBalanceCents ?? 0),
          status: data.status === 'inactive' ? 'inactive' : 'active',
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      });
      callbacks.onBankAccounts(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'bankAccounts');
      } catch (wrapped) {
        callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const unsubRecords = onSnapshot(
    query(collection(db, 'records'), where('ownerId', '==', uid)),
    (snap) => {
      const items: WorkRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId),
          companyId: String(data.companyId),
          companyName: String(data.companyName),
          bankAccountId: typeof data.bankAccountId === 'string' && data.bankAccountId ? data.bankAccountId : undefined,
          date: String(data.date),
          startTime: typeof data.startTime === 'string' && data.startTime ? data.startTime : undefined,
          endTime: typeof data.endTime === 'string' && data.endTime ? data.endTime : undefined,
          unpaidBreakMinutes: Number(data.unpaidBreakMinutes ?? 0),
          grossAmountCents: Number(data.grossAmountCents ?? 0),
          transportExpenseCents: Number(data.transportExpenseCents ?? 0),
          foodExpenseCents: Number(data.foodExpenseCents ?? 0),
          otherExpenseCents: Number(data.otherExpenseCents ?? 0),
          notes: String(data.notes ?? ''),
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      });
      callbacks.onRecords(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'records');
      } catch (wrapped) {
        callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const unsubGoals = onSnapshot(
    query(collection(db, 'goals'), where('ownerId', '==', uid)),
    (snap) => {
      const items: FinancialGoal[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId),
          type: data.type === 'gross_monthly' ? 'gross_monthly' : 'net_monthly',
          targetAmountCents: Number(data.targetAmountCents ?? 0),
          period: String(data.period),
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      });
      callbacks.onGoals(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'goals');
      } catch (wrapped) {
        callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unsubCompanies();
    unsubAccounts();
    unsubRecords();
    unsubGoals();
  };
}

// --- Cloud CRUD Operations ---
export async function cloudCreateCompany(company: Company): Promise<void> {
  const path = `companies/${company.id}`;
  try {
    await setDoc(doc(db, 'companies', company.id), {
      id: company.id,
      ownerId: company.ownerId,
      name: company.name.trim().slice(0, 120),
      status: company.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudUpdateCompany(
  companyId: string,
  updates: { name?: string; status?: Company['status'] },
  linkedRecords: WorkRecord[]
): Promise<void> {
  const path = `companies/${companyId}`;
  try {
    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.name !== undefined) {
      payload.name = updates.name.trim().slice(0, 120);
    }
    if (updates.status !== undefined) {
      payload.status = updates.status;
    }
    batch.update(doc(db, 'companies', companyId), payload);

    if (updates.name !== undefined) {
      const cleanName = updates.name.trim().slice(0, 120);
      for (const rec of linkedRecords) {
        if (rec.companyId === companyId && rec.companyName !== cleanName) {
          batch.update(doc(db, 'records', rec.id), {
            companyName: cleanName,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudDeleteCompany(companyId: string): Promise<void> {
  const path = `companies/${companyId}`;
  try {
    await deleteDoc(doc(db, 'companies', companyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudCreateBankAccount(account: BankAccount): Promise<void> {
  const path = `bankAccounts/${account.id}`;
  try {
    await setDoc(doc(db, 'bankAccounts', account.id), {
      id: account.id,
      ownerId: account.ownerId,
      bankCode: account.bankCode.slice(0, 20),
      bankName: account.bankName.trim().slice(0, 80),
      nickname: account.nickname.trim().slice(0, 80),
      accountType: account.accountType,
      initialBalanceCents: Math.round(account.initialBalanceCents),
      status: account.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudUpdateBankAccount(
  accountId: string,
  updates: Partial<Pick<BankAccount, 'bankCode' | 'bankName' | 'nickname' | 'accountType' | 'initialBalanceCents' | 'status'>>
): Promise<void> {
  const path = `bankAccounts/${accountId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.bankCode !== undefined) payload.bankCode = updates.bankCode.slice(0, 20);
    if (updates.bankName !== undefined) payload.bankName = updates.bankName.trim().slice(0, 80);
    if (updates.nickname !== undefined) payload.nickname = updates.nickname.trim().slice(0, 80);
    if (updates.accountType !== undefined) payload.accountType = updates.accountType;
    if (updates.initialBalanceCents !== undefined) payload.initialBalanceCents = Math.round(updates.initialBalanceCents);
    if (updates.status !== undefined) payload.status = updates.status;
    await updateDoc(doc(db, 'bankAccounts', accountId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudDeleteBankAccount(accountId: string): Promise<void> {
  const path = `bankAccounts/${accountId}`;
  try {
    await deleteDoc(doc(db, 'bankAccounts', accountId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudSaveRecord(record: WorkRecord, isEdit: boolean): Promise<void> {
  const path = `records/${record.id}`;
  const payload = {
    id: record.id,
    ownerId: record.ownerId,
    companyId: record.companyId,
    companyName: record.companyName.trim().slice(0, 120),
    bankAccountId: record.bankAccountId ?? '',
    date: record.date,
    startTime: record.startTime ?? '',
    endTime: record.endTime ?? '',
    unpaidBreakMinutes: Math.max(0, Math.round(record.unpaidBreakMinutes)),
    grossAmountCents: Math.max(0, Math.round(record.grossAmountCents)),
    transportExpenseCents: Math.max(0, Math.round(record.transportExpenseCents)),
    foodExpenseCents: Math.max(0, Math.round(record.foodExpenseCents)),
    otherExpenseCents: Math.max(0, Math.round(record.otherExpenseCents)),
    notes: (record.notes ?? '').trim().slice(0, 500),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isEdit) {
      const { id: _id, ownerId: _owner, ...updatePayload } = payload;
      await updateDoc(doc(db, 'records', record.id), updatePayload);
    } else {
      await setDoc(doc(db, 'records', record.id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function cloudDeleteRecord(recordId: string): Promise<void> {
  const path = `records/${recordId}`;
  try {
    await deleteDoc(doc(db, 'records', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudSaveGoal(goal: FinancialGoal, isEdit: boolean): Promise<void> {
  const path = `goals/${goal.id}`;
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'goals', goal.id), {
        type: goal.type,
        targetAmountCents: Math.max(1, Math.round(goal.targetAmountCents)),
        period: goal.period,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'goals', goal.id), {
        id: goal.id,
        ownerId: goal.ownerId,
        type: goal.type,
        targetAmountCents: Math.max(1, Math.round(goal.targetAmountCents)),
        period: goal.period,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function cloudDeleteGoal(goalId: string): Promise<void> {
  const path = `goals/${goalId}`;
  try {
    await deleteDoc(doc(db, 'goals', goalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudBatchRestore(items: {
  companies: Company[];
  bankAccounts: BankAccount[];
  records: WorkRecord[];
  goals: FinancialGoal[];
}): Promise<void> {
  // Commit companies and bank accounts first so record foreign-key exists() checks pass in Firestore Rules
  const firstBatch = writeBatch(db);
  for (const c of items.companies) {
    firstBatch.set(doc(db, 'companies', c.id), {
      id: c.id,
      ownerId: c.ownerId,
      name: c.name.trim().slice(0, 120),
      status: c.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  for (const a of items.bankAccounts) {
    firstBatch.set(doc(db, 'bankAccounts', a.id), {
      id: a.id,
      ownerId: a.ownerId,
      bankCode: a.bankCode.slice(0, 20),
      bankName: a.bankName.trim().slice(0, 80),
      nickname: a.nickname.trim().slice(0, 80),
      accountType: a.accountType,
      initialBalanceCents: Math.round(a.initialBalanceCents),
      status: a.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    if (items.companies.length > 0 || items.bankAccounts.length > 0) {
      await firstBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'companies/bankAccounts');
  }

  // Commit records and goals in chunks of 400
  const allSecond: Array<() => void> = [];
  const chunks: Array<Array<{ kind: 'record'; data: WorkRecord } | { kind: 'goal'; data: FinancialGoal }>> = [];
  const combined = [
    ...items.records.map((data) => ({ kind: 'record' as const, data })),
    ...items.goals.map((data) => ({ kind: 'goal' as const, data })),
  ];
  for (let i = 0; i < combined.length; i += 400) {
    chunks.push(combined.slice(i, i + 400));
  }
  void allSecond;

  for (const chunk of chunks) {
    const batch = writeBatch(db);
    for (const entry of chunk) {
      if (entry.kind === 'record') {
        const r = entry.data;
        batch.set(doc(db, 'records', r.id), {
          id: r.id,
          ownerId: r.ownerId,
          companyId: r.companyId,
          companyName: r.companyName.trim().slice(0, 120),
          bankAccountId: r.bankAccountId ?? '',
          date: r.date,
          startTime: r.startTime ?? '',
          endTime: r.endTime ?? '',
          unpaidBreakMinutes: Math.max(0, Math.round(r.unpaidBreakMinutes)),
          grossAmountCents: Math.max(0, Math.round(r.grossAmountCents)),
          transportExpenseCents: Math.max(0, Math.round(r.transportExpenseCents)),
          foodExpenseCents: Math.max(0, Math.round(r.foodExpenseCents)),
          otherExpenseCents: Math.max(0, Math.round(r.otherExpenseCents)),
          notes: (r.notes ?? '').trim().slice(0, 500),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const g = entry.data;
        batch.set(doc(db, 'goals', g.id), {
          id: g.id,
          ownerId: g.ownerId,
          type: g.type,
          targetAmountCents: Math.max(1, Math.round(g.targetAmountCents)),
          period: g.period,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'records/goals');
    }
  }
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBackupPayload,
  deduplicateBackupForRestore,
  generateMonthlyReportCSV,
  generateRecordsCSV,
  parseBankStatementFile,
  validateBackupJSON,
} from './exportBackup';
import { WorkRecord } from '../types/mova';

const sampleRecord: WorkRecord = {
  id: 'rec-1',
  ownerId: 'u1',
  companyId: 'comp-1',
  companyName: 'Estúdio Paulista',
  date: '2026-12-01',
  startTime: '09:00',
  endTime: '17:00',
  unpaidBreakMinutes: 60,
  grossAmountCents: 25000,
  transportExpenseCents: 1500,
  foodExpenseCents: 2500,
  otherExpenseCents: 0,
  notes: 'Projeto concluído',
};

test('CSV export includes UTF-8 BOM, headers, and formatted BRL net balance', () => {
  const csv = generateRecordsCSV([sampleRecord]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('Data'));
  assert.ok(csv.includes('Saldo Líquido'));
  assert.ok(csv.includes('01/12/2026'));
  assert.ok(csv.includes('Estúdio Paulista'));
  assert.ok(csv.includes('R$ 210,00'));
});

test('Monthly report CSV summarizes month totals and includes records', () => {
  const csv = generateMonthlyReportCSV('2026-12', [sampleRecord]);
  assert.ok(csv.includes('MOVA — Relatório Mensal'));
  assert.ok(csv.includes('Dezembro de 2026'));
  assert.ok(csv.includes('R$ 250,00'));
  assert.ok(csv.includes('R$ 210,00'));
});

test('Backup validation rejects non-MOVA JSON and deduplicates existing records on restore', () => {
  const bad = validateBackupJSON('{"app":"OUTRO"}');
  assert.equal(bad.valid, false);

  const payload = createBackupPayload({
    companies: [{ id: 'comp-1', ownerId: 'old', name: 'Estúdio Paulista', status: 'active' }],
    bankAccounts: [],
    records: [
      sampleRecord,
      { ...sampleRecord, id: 'rec-2', date: '2026-12-02' },
    ],
    goals: [],
  });

  const validated = validateBackupJSON(JSON.stringify(payload));
  assert.equal(validated.valid, true);
  assert.ok(validated.payload);

  const deduped = deduplicateBackupForRestore(
    {
      companies: [{ id: 'comp-local', ownerId: 'u2', name: 'estúdio paulista', status: 'active' }],
      bankAccounts: [],
      records: [{ ...sampleRecord, id: 'rec-local', ownerId: 'u2' }],
      goals: [],
    },
    validated.payload,
    'u2'
  );

  assert.equal(deduped.companiesToAdd.length, 0);
  assert.equal(deduped.recordsToAdd.length, 1);
  assert.equal(deduped.recordsToAdd[0].id, 'rec-2');
  assert.equal(deduped.recordsToAdd[0].companyId, 'comp-local');
  assert.equal(deduped.skippedDuplicates, 2);
});

test('Bank statement parser supports Brazilian CSV and OFX formats', () => {
  const csvSample = [
    'Data;Descrição;Valor',
    '01/12/2026;PIX RECEBIDO CLIENTE;450,00',
    '01/12/2026;UBER TRIP;-24,50',
    '01/12/2026;IFOOD RESTAURANTE;-38,90',
  ].join('\n');

  const csvEntries = parseBankStatementFile(csvSample, 'extrato_nubank.csv');
  assert.equal(csvEntries.length, 3);
  assert.equal(csvEntries[0].amountCents, 45000);
  assert.equal(csvEntries[0].suggestedCategory, 'gross');
  assert.equal(csvEntries[1].amountCents, -2450);
  assert.equal(csvEntries[1].suggestedCategory, 'transport');
  assert.equal(csvEntries[2].suggestedCategory, 'food');

  const ofxSample = `
    <OFX>
      <STMTTRN>
        <DTPOSTED>20261201120000
        <TRNAMT>320.00
        <MEMO>TED RECEBIDA PROJETO
      </STMTTRN>
    </OFX>
  `;
  const ofxEntries = parseBankStatementFile(ofxSample, 'itau.ofx');
  assert.equal(ofxEntries.length, 1);
  assert.equal(ofxEntries[0].date, '2026-12-01');
  assert.equal(ofxEntries[0].amountCents, 32000);
});

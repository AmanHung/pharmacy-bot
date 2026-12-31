const test = require('node:test');
const assert = require('node:assert/strict');
const { createRecordRepository } = require('../src/repository');

function fixture(records) {
  const reference = {
    async once() {
      return {forEach(cb) {for (const [key, val] of Object.entries(records)) cb({key, val: () => val});}};
    },
    child(key) {
      return {
        async transaction(fn) {
          if (fn(null) === undefined) return {committed: false};
          const updated = fn(records[key]);
          if (updated === undefined) return {committed: false};
          records[key] = updated;
          return {committed: true, snapshot: {exists: () => updated !== null}};
        },
        async update(updates) {records[key] = {...records[key], ...updates};},
      };
    },
    async update(updates) {for (const [key, value] of Object.entries(updates)) {
      if (value === null) delete records[key];
    }},
  };
  return createRecordRepository({ref: () => reference});
}

test('到期公告保留內容圖片並從清理日起提供三十天恢復期，SOP 與模糊期限不受影響', async () => {
  const now = Date.parse('2026-12-31T00:00:00Z');
  const base = {category: 'notice', status: 'open', createdAt: Date.parse('2026-10-01T00:00:00Z')};
  const records = {
    old: {...base, shortId: 'N-OLD', content: '10/20 前完成報名', sourceImagePath: 'private/image'},
    sop: {...base, content: '10/20 前完成', handbookSopId: 'sop-1'},
    forever: {...base, content: '長期規定'},
    future: {...base, content: '期限：2027/1/3'},
    ambiguous: {...base, content: '10/20 前登記，10/25 前繳費'},
    roc: {...base, content: '116年10月20日前登記'},
    other: {...base, category: 'handover', expiresAt: 1000},
    boundary: {...base, expiresAt: now},
    marker: {...base, content: '報名 #到期 2026-10-20'},
  };
  const repository = fixture(records);
  assert.equal(await repository.archiveExpiredNoticeRecords({}, now), 2);
  assert.equal(records.old.status, 'completed');
  assert.equal(records.old.completedAt, now);
  assert.equal(records.old.sourceImagePath, 'private/image');
  assert.match(records.old.completedByName, /系統/);
  for (const key of ['sop', 'forever', 'future', 'ambiguous', 'roc', 'other', 'boundary']) assert.equal(records[key].status, 'open');
  assert.equal(await repository.archiveExpiredNoticeRecords({}, now), 0);
  const day = 86400000;
  assert.equal(await repository.removeCompletedRecordsBefore({}, now + 29 * day - 30 * day), 0);
  assert.equal(await repository.removeCompletedRecordsBefore({}, now + 31 * day - 30 * day), 2);
});

test('人工恢復到期公告後，不會被下次自動清理再次下架', async () => {
  const records = {old: {shortId: 'N-OLD', category: 'notice', status: 'open', content: '期限：2026/10/20', expiresAt: 1000}};
  const repository = fixture(records);
  await repository.archiveExpiredNoticeRecords({}, 2000);
  const restored = await repository.restoreRecord({}, 'N-OLD', {restoredAt: 3000, restoredByUserId: 'U1', restoredByName: '測試'});
  assert.equal(restored.expiresAt, null);
  assert.equal(restored.autoArchiveExempt, true);
  assert.equal(await repository.archiveExpiredNoticeRecords({}, 4000), 0);
  assert.equal(records.old.status, 'open');
});

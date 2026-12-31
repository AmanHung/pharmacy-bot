const test = require('node:test');
const assert = require('node:assert/strict');
const {
  extractEducationDeadline,
  extractNoticeDeadline,
} = require('../src/deadlines');

test('解析公告截止日期並移除控制文字', () => {
  assert.deepEqual(
    extractNoticeDeadline('7 月盤點提醒 #到期 2026-07-31'),
    {
      content: '7 月盤點提醒',
      expiresAt: Date.UTC(2026, 6, 31, 15, 59, 59, 999),
    },
  );
});

test('extracts education dates and rolls past month-day dates into the next year', () => {
  const beforeCourse = Date.UTC(2026, 6, 24, 8, 0, 0);
  assert.equal(
    extractEducationDeadline('8/4 上課請登記', beforeCourse),
    Date.UTC(2026, 7, 4, 15, 59, 59, 999),
  );
  assert.equal(
    extractEducationDeadline('1/3 課程', beforeCourse),
    Date.UTC(2027, 0, 3, 15, 59, 59, 999),
  );
  assert.equal(extractEducationDeadline('8/4 聚餐', beforeCourse), null);
  assert.equal(extractEducationDeadline('2/30 上課', beforeCourse), null);
});

test('拒絕無效公告截止日期', () => {
  assert.deepEqual(extractNoticeDeadline('提醒 #到期 2026-02-30'), {
    error: 'invalid-notice-deadline',
  });
  assert.deepEqual(extractNoticeDeadline('提醒 #到期 7/31'), {
    error: 'invalid-notice-deadline',
  });
});

test('僅辨識明確公告期限，模糊日期保留待確認', () => {
  const posted = Date.parse('2026-10-01T00:00:00Z');
  const expiry = Date.parse('2026-10-20T15:59:59.999Z');
  for (const content of ['公告 10/20 前完成報名', '截止日：2026/10/20', '有效至 2026年10月20日']) {
    assert.equal(extractNoticeDeadline(content, posted).expiresAt, expiry);
  }
  for (const content of ['10/20 活動公告', '長期調劑規定', '10/20 前登記，10/25 前繳費', '2/30 前完成', '115/10/20 前完成', '1/3 前完成']) {
    assert.equal(extractNoticeDeadline(content, posted).expiresAt, null, content);
  }
});

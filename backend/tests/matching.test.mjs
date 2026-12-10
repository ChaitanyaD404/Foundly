import assert from 'node:assert/strict';
import test from 'node:test';
import { initDatabase } from '../db.mjs';
import { computeDeterministicMatch } from '../matching.mjs';
import { createReportMatcher } from '../report-matcher.mjs';

const camera = {
  category: 'Electronics', title: 'Black camera', brand_model: 'Leica Q2', color: 'Black',
  distinguishing_marks: 'Leather strap', location: 'Campus library', date_time: '2026-12-10T10:00:00Z',
};

function match(changes) {
  return computeDeterministicMatch(camera, { ...camera, ...changes });
}

test('finds a strong candidate from descriptions, place, and time even without photos', () => {
  const result = match({ location: 'Campus library study room', date_time: '2026-12-10T10:30:00Z' });
  assert.equal(result.eligible, true);
  assert.equal(result.imageScore, null);
  assert.equal(result.textScore, 100);
  assert.equal(result.locationScore, 75);
  assert.equal(result.timeDeltaLabel, '< 1 hr apart');
});

test('rejects conflicting camera models even if the photo signal is identical', () => {
  const image_features = JSON.stringify({ hash: '0'.repeat(64), embedding: [1, 0] });
  const result = computeDeterministicMatch(
    { ...camera, image_features },
    { ...camera, image_features, brand_model: 'Nikon Coolpix A900' }
  );
  assert.equal(result.imageScore, 100);
  assert.equal(result.eligible, false);
});

test('rejects incompatible categories and implausible incident windows', () => {
  assert.equal(match({ category: 'Books' }).eligible, false);
  assert.equal(match({ date_time: '2026-12-10T08:00:00Z' }).eligible, true);
  assert.equal(match({ date_time: '2026-12-10T07:59:59Z' }).eligible, false);
  assert.equal(match({ date_time: '2027-01-09T10:00:00Z' }).eligible, true);
  assert.equal(match({ date_time: '2027-01-09T10:00:01Z' }).eligible, false);
});

test('old reports without incident timestamps receive a lower time score', () => {
  const result = match({ date_time: null });
  assert.equal(result.eligible, true);
  assert.equal(result.timeScore, 30);
  assert.equal(result.timeDeltaLabel, 'Incident time unavailable');
  assert.ok(result.overallScore < match({}).overallScore);
});

test('a matching retry inserts one candidate and sends only one participant alert event', (t) => {
  const db = initDatabase(':memory:');
  t.after(() => db.close());
  const now = camera.date_time;
  const insertUser = db.prepare('INSERT INTO users (id, email, name, created_at) VALUES (?, ?, ?, ?)');
  insertUser.run('owner', 'owner@example.test', 'Owner', now);
  insertUser.run('finder', 'finder@example.test', 'Finder', now);
  const insertReport = db.prepare(`
    INSERT INTO reports (id, user_id, type, title, category, brand_model, color,
      distinguishing_marks, location, date_time, contact_preference, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'In app', ?)
  `);
  function addReport(id, user, type, model = camera.brand_model) {
    insertReport.run(id, user, type, camera.title, camera.category, model, camera.color,
      camera.distinguishing_marks, camera.location, camera.date_time, now);
  }
  addReport('lost', 'owner', 'lost');
  addReport('same-member', 'owner', 'found');
  addReport('different-model', 'finder', 'found', 'Nikon Coolpix A900');
  addReport('found', 'finder', 'found');

  const notify = t.mock.fn();
  const matchReport = createReportMatcher(db, notify);
  const findReport = db.prepare('SELECT * FROM reports WHERE id = ?');
  assert.equal(matchReport(findReport.get('lost')), 1);
  assert.equal(matchReport(findReport.get('found')), 0);
  const records = db.prepare('SELECT * FROM matches').all();
  assert.equal(records.length, 1);
  assert.equal(records[0].found_report_id, 'found');
  assert.equal(notify.mock.callCount(), 1);
  assert.deepEqual(notify.mock.calls[0].arguments.slice(0, 3), [
    { lost_user_id: 'owner', found_user_id: 'finder' }, records[0].id, 'match',
  ]);
});

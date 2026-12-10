import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function initDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role = 'member'),
      auth_provider TEXT NOT NULL DEFAULT 'password' CHECK (auth_provider IN ('password', 'google')),
      google_sub TEXT UNIQUE,
      email_verified INTEGER NOT NULL DEFAULT 0,
      password_hash TEXT,
      password_salt TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS push_devices (
      token TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_push_devices_session ON push_devices(session_id);

    CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS oauth_states (
      state_hash TEXT PRIMARY KEY,
      code_verifier TEXT NOT NULL,
      nonce TEXT NOT NULL,
      redirect_after TEXT NOT NULL DEFAULT '/dashboard',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('lost', 'found')),
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      brand_model TEXT NOT NULL,
      color TEXT NOT NULL,
      distinguishing_marks TEXT NOT NULL,
      location TEXT NOT NULL,
      date_time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active Search',
      contact_preference TEXT NOT NULL,
      image_key TEXT,
      image_mime TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_reports_user_id ON reports(user_id);
    CREATE INDEX IF NOT EXISTS idx_reports_type ON reports(type);

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      lost_report_id TEXT NOT NULL,
      found_report_id TEXT NOT NULL,
      lost_user_id TEXT NOT NULL,
      found_user_id TEXT NOT NULL,
      overall_score INTEGER NOT NULL,
      category_score INTEGER NOT NULL,
      text_score INTEGER NOT NULL,
      location_score INTEGER NOT NULL,
      time_score INTEGER NOT NULL,
      distance_label TEXT NOT NULL,
      time_delta_label TEXT NOT NULL,
      highlights_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending Verification'
        CHECK (status IN ('Pending Verification', 'Verified', 'Dismissed')),
      verification_note TEXT,
      verified_by_user_id TEXT,
      verified_at TEXT,
      created_at TEXT NOT NULL,
      UNIQUE (lost_report_id, found_report_id),
      FOREIGN KEY (lost_report_id) REFERENCES reports(id) ON DELETE CASCADE,
      FOREIGN KEY (found_report_id) REFERENCES reports(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_matches_users ON matches(lost_user_id, found_user_id);

    CREATE TABLE IF NOT EXISTS recoveries (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL UNIQUE,
      lost_report_id TEXT NOT NULL,
      found_report_id TEXT NOT NULL,
      lost_user_id TEXT NOT NULL,
      found_user_id TEXT NOT NULL,
      handoff_code TEXT NOT NULL,
      custodian_location TEXT NOT NULL,
      current_stage TEXT NOT NULL DEFAULT 'Scheduling'
        CHECK (current_stage IN ('Verification', 'Scheduling', 'Handoff Ready', 'Reunited')),
      owner_confirmed_at TEXT,
      finder_confirmed_at TEXT,
      steps_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      action_path TEXT NOT NULL,
      created_at TEXT NOT NULL,
      read_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at);

    CREATE INDEX IF NOT EXISTS idx_recoveries_users ON recoveries(lost_user_id, found_user_id);
  `);

  // Safe additive migrations for existing local foundly.db files
  const userCols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  if (!userCols.includes('auth_provider')) {
    db.exec("ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'password'");
  }
  if (!userCols.includes('google_sub')) {
    db.exec('ALTER TABLE users ADD COLUMN google_sub TEXT');
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub)');
  }
  if (!userCols.includes('email_verified')) {
    db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0');
  }

  if (!userCols.includes('facebook_id')) {
    db.exec('ALTER TABLE users ADD COLUMN facebook_id TEXT');
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_facebook_id ON users(facebook_id)');

  const reportCols = db.prepare('PRAGMA table_info(reports)').all().map((c) => c.name);
  if (!reportCols.includes('image_key')) {
    db.exec('ALTER TABLE reports ADD COLUMN image_key TEXT');
  }
  if (!reportCols.includes('image_mime')) {
    db.exec('ALTER TABLE reports ADD COLUMN image_mime TEXT');
  }

  for (const name of ['image_features', 'claim_question', 'claim_hash', 'claim_salt']) {
    if (!reportCols.includes(name)) db.exec(`ALTER TABLE reports ADD COLUMN ${name} TEXT`);
  }
  const matchCols = db.prepare('PRAGMA table_info(matches)').all().map((c) => c.name);
  if (!matchCols.includes('image_score')) db.exec('ALTER TABLE matches ADD COLUMN image_score INTEGER');
  if (!matchCols.includes('claim_attempts')) db.exec('ALTER TABLE matches ADD COLUMN claim_attempts INTEGER NOT NULL DEFAULT 0');
  if (!matchCols.includes('last_claim_attempt')) db.exec('ALTER TABLE matches ADD COLUMN last_claim_attempt TEXT');

  return db;
}

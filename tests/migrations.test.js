import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('additive D1 migrations execute against existing schema without deleting rows', () => {
  const database = new DatabaseSync(':memory:');
  try {
    database.exec(fs.readFileSync(path.join(root, 'server', 'schema.sql'), 'utf8'));
    database.prepare(`INSERT INTO vehicles (plate_number, name, capacity_label)
      VALUES (?, ?, ?)`).run('29E-54814', 'Existing truck', '2 tấn');
    const migrationDirectory = path.join(root, 'worker', 'migrations');
    const migrationFiles = fs.readdirSync(migrationDirectory).filter((name) => name.endsWith('.sql')).sort();
    for (const filename of migrationFiles) {
      database.exec(fs.readFileSync(path.join(migrationDirectory, filename), 'utf8'));
    }
    const vehicle = database.prepare('SELECT plate_number FROM vehicles WHERE id = 1').get();
    const rateLimitTable = database.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`).get('public_rate_limits');
    const settingsTable = database.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`).get('company_settings');
    assert.equal(vehicle?.plate_number, '29E-54814');
    assert.ok(rateLimitTable);
    assert.ok(settingsTable);
  } finally {
    database.close();
  }
});

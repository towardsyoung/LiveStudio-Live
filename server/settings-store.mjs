import { mkdirSync, chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function settingsStore(directory = join(homedir(), '.livestudio-live')) {
  const databases = new WeakMap();
  return function databaseFor(req) {
    const server = req.socket.server;
    if (databases.has(server)) return databases.get(server);
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const file = join(directory, 'interaction.sqlite');
    const db = new DatabaseSync(file);
    try {
      chmodSync(file, 0o600);
      db.exec(`CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, value TEXT);
        CREATE TABLE IF NOT EXISTS misses(term TEXT PRIMARY KEY, sample TEXT, hits INTEGER, last TEXT, hidden INTEGER DEFAULT 0)`);
    } catch (error) {
      db.close();
      throw error;
    }
    databases.set(server, db);
    server.once('close', () => { databases.delete(server); db.close(); });
    return db;
  };
}

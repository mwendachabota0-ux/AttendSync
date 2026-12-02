import { db, initDb } from './sqlite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '../data');

function readJson(file: string) {
  return JSON.parse(fs.readFileSync(file, 'utf-8'));
}

function migrateUsers() {
  const usersFile = path.join(DATA_DIR, 'users.json');
  if (!fs.existsSync(usersFile)) return;
  const users = readJson(usersFile);
  const stmt = db.prepare('INSERT OR IGNORE INTO users (id, username, password, created_at) VALUES (?, ?, ?, ?)');
  for (const u of users) {
    stmt.run(u.id, u.username, u.password, u.createdAt || new Date().toISOString());
  }
}

function migrateFaces() {
  const facesFile = path.join(DATA_DIR, 'faces.json');
  if (!fs.existsSync(facesFile)) return;
  const faces = readJson(facesFile);
  const stmt = db.prepare('INSERT OR IGNORE INTO faces (id, user_id, name, descriptors, enrollment_date, enrollment_count) VALUES (?, ?, ?, ?, ?, ?)');
  for (const f of faces) {
    stmt.run(f.id || f.userId, f.userId, f.userName, JSON.stringify(f.faceDescriptors), f.enrollmentDate, f.enrollmentCount);
  }
}

function migrateSubmissions() {
  const submissionsFile = path.join(DATA_DIR, 'submissions.json');
  if (!fs.existsSync(submissionsFile)) return;
  const submissions = readJson(submissionsFile);
  const stmt = db.prepare('INSERT OR IGNORE INTO submissions (id, user_id, session_id, timestamp, data) VALUES (?, ?, ?, ?, ?)');
  for (const s of submissions) {
    stmt.run(s.id, s.userId, s.sessionId, s.timestamp, JSON.stringify(s.data));
  }
}

function main() {
  initDb();
  migrateUsers();
  migrateFaces();
  migrateSubmissions();
  console.log('Migration complete.');
}

main();

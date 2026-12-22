import { DatabaseSync } from 'node:sqlite';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';

function sha256File(filePath: string): string {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

export interface BackupVerificationResult {
  backupFile: string;
  manifestFile: string;
  sha256: string;
  sizeBytes: number;
  sourceIntegrity: string;
  restoredIntegrity: string;
  tableCountsMatch: boolean;
  tableCounts: Record<string, number>;
  verifiedAt: string;
}

export function runSqliteBackupAndVerify(sourceDbPath?: string, backupDir?: string): BackupVerificationResult {
  const dbPath = path.resolve(sourceDbPath || process.env.SQLITE_DB_PATH || path.join(process.cwd(), 'data', 'gcc-tax-platform.db'));
  if (!fs.existsSync(dbPath)) {
    throw new Error(`Source SQLite database not found at ${dbPath}`);
  }
  const outDir = path.resolve(backupDir || process.env.DATABASE_BACKUP_DIR || path.join(process.cwd(), 'data', 'backups'));
  fs.mkdirSync(outDir, { recursive: true });

  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = path.join(outDir, `gcc-tax-backup-${ts}.db`);
  const manifestFile = `${backupFile}.manifest.json`;

  // 1. Online consistent snapshot using VACUUM INTO (safe while WAL is active)
  const srcDb = new DatabaseSync(dbPath);
  const sourceIntegrityRow = srcDb.prepare('PRAGMA integrity_check;').get() as { integrity_check: string };
  const escapedBackup = backupFile.replace(/'/g, "''");
  srcDb.exec(`VACUUM INTO '${escapedBackup}';`);

  const tables = (srcDb
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
    .all() as Array<{ name: string }>).map((r) => r.name);

  const sourceCounts: Record<string, number> = {};
  for (const t of tables) {
    const row = srcDb.prepare(`SELECT COUNT(*) AS cnt FROM "${t.replace(/"/g, '""')}"`).get() as { cnt: number };
    sourceCounts[t] = row.cnt;
  }
  srcDb.close();

  // 2. Restore test into isolated temp directory & verify integrity + exact row counts
  const tmpRestoreDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-tax-restore-'));
  const restoredPath = path.join(tmpRestoreDir, 'restored.db');
  fs.copyFileSync(backupFile, restoredPath);

  let restoredIntegrity = 'ERROR';
  let tableCountsMatch = true;
  try {
    const restDb = new DatabaseSync(restoredPath);
    const rRow = restDb.prepare('PRAGMA integrity_check;').get() as { integrity_check: string };
    restoredIntegrity = rRow.integrity_check;
    for (const t of tables) {
      const row = restDb.prepare(`SELECT COUNT(*) AS cnt FROM "${t.replace(/"/g, '""')}"`).get() as { cnt: number };
      if (row.cnt !== sourceCounts[t]) {
        tableCountsMatch = false;
      }
    }
    restDb.close();
  } finally {
    fs.rmSync(tmpRestoreDir, { recursive: true, force: true });
  }

  const stat = fs.statSync(backupFile);
  const sha256 = sha256File(backupFile);
  const result: BackupVerificationResult = {
    backupFile,
    manifestFile,
    sha256,
    sizeBytes: stat.size,
    sourceIntegrity: sourceIntegrityRow.integrity_check,
    restoredIntegrity,
    tableCountsMatch,
    tableCounts: sourceCounts,
    verifiedAt: new Date().toISOString(),
  };

  fs.writeFileSync(manifestFile, JSON.stringify(result, null, 2), 'utf8');
  return result;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = runSqliteBackupAndVerify();
  console.log('================================================================');
  console.log('🗄️  SQLITE BACKUP & RESTORE VERIFICATION');
  console.log(`   Backup File : ${res.backupFile}`);
  console.log(`   Size Bytes  : ${res.sizeBytes}`);
  console.log(`   SHA-256     : ${res.sha256}`);
  console.log(`   Source Check: ${res.sourceIntegrity}`);
  console.log(`   Restore Chk : ${res.restoredIntegrity}`);
  console.log(`   Counts Match: ${res.tableCountsMatch}`);
  console.log(`   Tables      : ${Object.keys(res.tableCounts).length}`);
  console.log('================================================================');
  if (res.sourceIntegrity !== 'ok' || res.restoredIntegrity !== 'ok' || !res.tableCountsMatch) {
    process.exit(1);
  }
}

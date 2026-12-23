import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

const dir = resolve(import.meta.dirname, "../../migrations");
const MIGRATION_SQL = readdirSync(dir)
  .filter((name) => name.endsWith(".sql"))
  .sort()
  .map((name) => readFileSync(resolve(dir, name), "utf8"))
  .join("\n");

class SqlitePreparedStatement {
  private values: SQLInputValue[] = [];

  constructor(
    private readonly db: DatabaseSync,
    private readonly query: string,
  ) {}

  bind(...values: unknown[]) {
    this.values = values.map((value) => (value === undefined ? null : (value as SQLInputValue)));
    return this;
  }

  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const stmt = this.db.prepare(this.query);
    const row = stmt.get(...this.values);
    if (row === undefined) return null;
    return (column === undefined ? row : row[column]) as T;
  }

  async all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }> {
    const stmt = this.db.prepare(this.query);
    const rows = stmt.all(...this.values);
    return { results: rows as T[], success: true };
  }

  executeBatchStatement() {
    const results = this.db.prepare(this.query).all(...this.values);
    const meta = this.db.prepare("SELECT changes() AS changes").get();
    return { success: true, results, meta };
  }

  async run(): Promise<{ success: boolean; meta: { changes: number } }> {
    const stmt = this.db.prepare(this.query);
    const result = stmt.run(...this.values);
    return { success: true, meta: { changes: Number(result.changes) } };
  }
}

/**
 * 基于 Node 24 内置 node:sqlite 构造内存 D1Database 适配器，
 * 直接执行真实 migrations 中的所有 SQL，让本地与 CI 无需联网即可跑全链路 SQL 集成测试。
 */
export function createTestD1Database(): D1Database {
  const db = new DatabaseSync(":memory:");
  db.exec(MIGRATION_SQL);

  return {
    async batch(statements: SqlitePreparedStatement[]) {
      db.exec("BEGIN");
      try {
        const results = statements.map((stmt) => stmt.executeBatchStatement());
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    prepare(query: string) {
      return new SqlitePreparedStatement(db, query);
    },
  } as unknown as D1Database;
}

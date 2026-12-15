import { DatabaseSync } from "node:sqlite";
import { D1Store, ensureD1Schema, type D1DatabaseLike } from "../server/store";

// Execute the actual D1 SQL against SQLite, with independent adapters sharing a
// database. Every async get/CAS boundary permits competing "Worker" requests.
export async function sqliteD1() {
  const sqlite = new DatabaseSync(":memory:");
  const db: D1DatabaseLike = {
    exec: async (sql) => {
      sqlite.exec(sql);
    },
    prepare: (sql) => ({
      bind: (...values: unknown[]) => ({
        first: async <T>() =>
          (sqlite.prepare(sql).get(...(values as never[])) ?? null) as T | null,
        all: async <T>() => ({
          results: sqlite.prepare(sql).all(...(values as never[])) as T[],
        }),
        run: async () => ({
          meta: {
            changes: Number(
              sqlite.prepare(sql).run(...(values as never[])).changes,
            ),
          },
        }),
      }),
    }),
  };
  await ensureD1Schema(db);
  return { db, sqlite, store: new D1Store(db) };
}

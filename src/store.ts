import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

export type PersistedState = { users: any[]; carts: any[]; previews: any[]; orders: any[]; groups?: any[] };
const file = path.resolve(process.env.STATE_FILE ?? "./data/state.json");
const empty: PersistedState = { users: [], carts: [], previews: [], orders: [] };
const databaseUrl = process.env.DATABASE_URL;
if (process.env.RENDER === "true" && !databaseUrl) {
  throw Error("DATABASE_URL is required on Render");
}
const pool = databaseUrl ? new pg.Pool({connectionString:databaseUrl,max:1,connectionTimeoutMillis:10000}) : undefined;
pool?.on("error", () => console.error("Idle database connection closed"));

export async function loadState(): Promise<PersistedState> {
  if (pool) {
    await pool.query(`CREATE TABLE IF NOT EXISTS twiggy_state (
      id integer PRIMARY KEY CHECK (id = 1), snapshot jsonb NOT NULL
    )`);
    const {rows} = await pool.query<{snapshot:PersistedState}>("SELECT snapshot FROM twiggy_state WHERE id = 1");
    return rows[0]?.snapshot ?? structuredClone(empty);
  }
  try { return JSON.parse(await readFile(file, "utf8")); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return structuredClone(empty);
    throw error;
  }
}

let pending = Promise.resolve();
export function saveState(state: PersistedState) {
  // Capture before yielding. Two users checking out concurrently must write
  // snapshots in mutation order and never race to rename the same temp file.
  const snapshot = JSON.stringify(state);
  const write = pending.then(() => replace(snapshot));
  pending = write.catch(() => {});
  return write;
}

async function replace(snapshot: string) {
  if (pool) {
    await pool.query(`INSERT INTO twiggy_state (id, snapshot) VALUES (1, $1::jsonb)
      ON CONFLICT (id) DO UPDATE SET snapshot = EXCLUDED.snapshot`, [snapshot]);
    return;
  }
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await writeFile(tmp, snapshot, {encoding:"utf8",mode:0o600});
  // Atomic replacement prevents a killed process from leaving a half-written state file.
  const { rename } = await import("node:fs/promises");
  await rename(tmp, file);
}

import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

export type PersistedState = { users: any[]; carts: any[]; previews: any[]; orders: any[] };
const file = path.resolve(process.env.STATE_FILE ?? "./data/state.json");
const empty: PersistedState = { users: [], carts: [], previews: [], orders: [] };

export async function loadState(): Promise<PersistedState> {
  try { return JSON.parse(await readFile(file, "utf8")); }
  catch { return structuredClone(empty); }
}

export async function saveState(state: PersistedState) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await writeFile(tmp, JSON.stringify(state, null, 2), "utf8");
  // Atomic replacement prevents a killed process from leaving a half-written state file.
  const { rename } = await import("node:fs/promises");
  await rename(tmp, file);
}

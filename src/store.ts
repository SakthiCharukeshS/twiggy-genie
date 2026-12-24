import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

export type PersistedState = { users: any[]; carts: any[]; previews: any[]; orders: any[]; groups?: any[] };
const file = path.resolve(process.env.STATE_FILE ?? "./data/state.json");
const empty: PersistedState = { users: [], carts: [], previews: [], orders: [] };

export async function loadState(): Promise<PersistedState> {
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
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await writeFile(tmp, snapshot, {encoding:"utf8",mode:0o600});
  // Atomic replacement prevents a killed process from leaving a half-written state file.
  const { rename } = await import("node:fs/promises");
  await rename(tmp, file);
}

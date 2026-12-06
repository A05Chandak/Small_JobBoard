// Persistent JSON-file storage for saved job IDs.
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_SAVED_PATH = new URL("../saved-jobs.json", import.meta.url);

// Serialize read-modify-write operations per file path to prevent concurrent overwrites.
const fileQueues = new Map();

function normalizePathKey(filePath) {
  if (filePath instanceof URL) {
    return fileURLToPath(filePath);
  }
  return resolve(String(filePath));
}

function enqueue(filePath, task) {
  const key = normalizePathKey(filePath);
  const previous = fileQueues.get(key) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(task);
  const tail = next.catch(() => {});
  fileQueues.set(key, tail);
  tail.finally(() => {
    if (fileQueues.get(key) === tail) {
      fileQueues.delete(key);
    }
  });
  return next;
}

function sanitizeIds(parsed) {
  if (!Array.isArray(parsed)) return [];
  const seen = new Set();
  const ids = [];
  for (const item of parsed) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        ids.push(trimmed);
      }
    }
  }
  return ids;
}

async function readIdsUnlocked(filePath) {
  try {
    const raw = await readFile(filePath, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      console.warn(`Unexpected saved jobs structure at ${normalizePathKey(filePath)}; treating as empty.`);
      return [];
    }
    return sanitizeIds(parsed);
  } catch (err) {
    if (err?.code === "ENOENT") {
      return [];
    }
    if (err instanceof SyntaxError) {
      console.warn(`Malformed saved jobs JSON at ${normalizePathKey(filePath)}; treating as empty.`);
      return [];
    }
    throw err;
  }
}

async function writeIdsUnlocked(filePath, ids) {
  const targetPath = normalizePathKey(filePath);
  await mkdir(dirname(targetPath), { recursive: true });
  const tempPath = `${targetPath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
  const payload = JSON.stringify(ids, null, 2) + "\n";

  try {
    await writeFile(tempPath, payload, "utf8");
    await rename(tempPath, targetPath);
  } catch (err) {
    await unlink(tempPath).catch(() => {});
    throw err;
  }
}

export function loadSavedIds(filePath = DEFAULT_SAVED_PATH) {
  return enqueue(filePath, () => readIdsUnlocked(filePath));
}

export function saveJobId(filePath = DEFAULT_SAVED_PATH, jobId) {
  return enqueue(filePath, async () => {
    const ids = await readIdsUnlocked(filePath);
    if (ids.includes(jobId)) {
      return { savedIds: ids, alreadySaved: true };
    }
    const updated = [...ids, jobId];
    await writeIdsUnlocked(filePath, updated);
    return { savedIds: updated, alreadySaved: false };
  });
}

export function removeSavedJobId(filePath = DEFAULT_SAVED_PATH, jobId) {
  return enqueue(filePath, async () => {
    const ids = await readIdsUnlocked(filePath);
    if (!ids.includes(jobId)) {
      return { savedIds: ids, removed: false };
    }
    const updated = ids.filter((id) => id !== jobId);
    await writeIdsUnlocked(filePath, updated);
    return { savedIds: updated, removed: true };
  });
}

export function clearSavedJobs(filePath = DEFAULT_SAVED_PATH) {
  return enqueue(filePath, async () => {
    const ids = await readIdsUnlocked(filePath);
    if (ids.length === 0) {
      return { savedIds: [], removedCount: 0 };
    }
    await writeIdsUnlocked(filePath, []);
    return { savedIds: [], removedCount: ids.length };
  });
}

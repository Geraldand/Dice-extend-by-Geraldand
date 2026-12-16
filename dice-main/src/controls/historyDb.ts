// File: src/controls/historyDb.ts
import { DiceGroupHistory, RoomRollHistory } from "./history";

const DB_NAME = "obr_dice_history_v1";
const DB_VERSION = 1;
const STORE_NAME = "rolls";
const MAX_RECORDS_PER_ROOM = 1000;
const LOCAL_SYNC_CHANNEL = "rodeo.owlbear.dice/local-history-sync";

interface StoredRollRecord extends RoomRollHistory {
  roomId: string;
}

export type LocalHistorySyncMessage =
  | { type: "ADD"; roomId: string; entry: RoomRollHistory }
  | { type: "BATCH"; roomId: string; entries: RoomRollHistory[] }
  | { type: "CLEAR"; roomId: string };

let dbPromise: Promise<IDBDatabase> | null = null;

function openHistoryDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("roomId", "roomId", { unique: false });
        store.createIndex("roomTimestamp", ["roomId", "timestamp"], { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
  });
  return dbPromise;
}

export function notifyLocalHistorySync(msg: LocalHistorySyncMessage) {
  if (typeof BroadcastChannel === "undefined") return;
  try {
    const channel = new BroadcastChannel(LOCAL_SYNC_CHANNEL);
    channel.postMessage(msg);
    channel.close();
  } catch {
    // Ignore restricted broadcast contexts
  }
}

export function subscribeLocalHistorySync(
  handler: (msg: LocalHistorySyncMessage) => void
): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  try {
    const channel = new BroadcastChannel(LOCAL_SYNC_CHANNEL);
    channel.onmessage = (event) => {
      if (event.data) handler(event.data as LocalHistorySyncMessage);
    };
    return () => channel.close();
  } catch {
    return () => {};
  }
}

export async function saveRollToDb(
  roomId: string,
  entry: RoomRollHistory,
  broadcastLocal = true
): Promise<void> {
  if (!roomId || !entry?.id) return;
  try {
    const db = await openHistoryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const record: StoredRollRecord = { ...entry, roomId };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    if (broadcastLocal) {
      notifyLocalHistorySync({ type: "ADD", roomId, entry });
    }
    trimRoomRecords(roomId).catch(() => {});
  } catch (err) {
    console.warn("IndexedDB saveRollToDb failed:", err);
  }
}

export async function saveRollsBatchToDb(
  roomId: string,
  entries: RoomRollHistory[],
  broadcastLocal = true
): Promise<void> {
  if (!roomId || entries.length === 0) return;
  try {
    const db = await openHistoryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      for (const entry of entries) {
        if (entry && entry.id) {
          store.put({ ...entry, roomId } as StoredRollRecord);
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    if (broadcastLocal) {
      notifyLocalHistorySync({ type: "BATCH", roomId, entries });
    }
    trimRoomRecords(roomId).catch(() => {});
  } catch (err) {
    console.warn("IndexedDB saveRollsBatchToDb failed:", err);
  }
}

export async function loadRoomRollsFromDb(
  roomId: string,
  limit = MAX_RECORDS_PER_ROOM
): Promise<RoomRollHistory[]> {
  if (!roomId) return [];
  try {
    const db = await openHistoryDb();
    return await new Promise<RoomRollHistory[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const index = tx.objectStore(STORE_NAME).index("roomId");
      const request = index.getAll(IDBKeyRange.only(roomId));
      request.onsuccess = () => {
        const list = (request.result as StoredRollRecord[]) || [];
        list.sort((a, b) => a.timestamp - b.timestamp);
        resolve(list.slice(-limit));
      };
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.warn("IndexedDB loadRoomRollsFromDb failed:", err);
    return [];
  }
}

export async function clearRoomRollsInDb(roomId: string): Promise<void> {
  if (!roomId) return;
  try {
    const db = await openHistoryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const index = store.index("roomId");
      const request = index.openKeyCursor(IDBKeyRange.only(roomId));
      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor) {
          store.delete(cursor.primaryKey);
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    notifyLocalHistorySync({ type: "CLEAR", roomId });
  } catch (err) {
    console.warn("IndexedDB clearRoomRollsInDb failed:", err);
  }
}

async function trimRoomRecords(roomId: string): Promise<void> {
  const db = await openHistoryDb();
  const all = await new Promise<StoredRollRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).index("roomId").getAll(IDBKeyRange.only(roomId));
    request.onsuccess = () => resolve((request.result as StoredRollRecord[]) || []);
    request.onerror = () => reject(request.error);
  });
  if (all.length <= MAX_RECORDS_PER_ROOM) return;
  all.sort((a, b) => a.timestamp - b.timestamp);
  const toDelete = all.slice(0, all.length - MAX_RECORDS_PER_ROOM);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    for (const item of toDelete) {
      store.delete(item.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Shared critical evaluation helper for both history and live effects
export function evaluateCriticalFromGroups(
  groups?: DiceGroupHistory[],
  fallbackDice?: { type: string; value: number }[],
  fallbackCombination?: string
): "SUCCESS" | "FAILURE" | null {
  let has20 = false;
  let has1 = false;

  const inspectGroup = (combination: string, diceList: { type: string; value: number }[]) => {
    if (combination === "HIGHEST" || combination === "LOWEST") {
      const d20s = diceList.filter((d) => d.type === "D20");
      if (d20s.length > 0) {
        const vals = d20s.map((d) => d.value || 0);
        const kept = combination === "HIGHEST" ? Math.max(...vals) : Math.min(...vals);
        if (kept === 20) has20 = true;
        if (kept === 1) has1 = true;
      }
      return;
    }

    for (const d of diceList) {
      if (d.type === "D20") {
        if (d.value === 20) has20 = true;
        if (d.value === 1) has1 = true;
      }
    }
  };

  if (groups && groups.length > 0) {
    for (const grp of groups) {
      inspectGroup(grp.combination || "SUM", grp.dice || []);
    }
  } else if (Array.isArray(fallbackDice)) {
    inspectGroup(fallbackCombination || "SUM", fallbackDice);
  }

  if (has20) return "SUCCESS";
  if (has1) return "FAILURE";
  return null;
}

// Build a compact summary entry for the tiny room metadata catch-up buffer
export function compactRollForRoomBuffer(entry: RoomRollHistory): RoomRollHistory {
  return {
    id: entry.id,
    playerId: entry.playerId,
    playerName: entry.playerName,
    playerColor: entry.playerColor,
    characterName: entry.characterName,
    label: entry.label,
    groups: entry.groups.map((g) => ({
      combination: g.combination,
      dice: g.dice.map((d) => ({
        id: d.id,
        type: d.type,
        style: d.style,
        value: d.value,
      })),
    })),
    total: entry.total,
    bonus: entry.bonus,
    criticalStatus: entry.criticalStatus,
    critTheme: entry.critTheme,
    fumbleTheme: entry.fumbleTheme,
    timestamp: entry.timestamp,
  };
}
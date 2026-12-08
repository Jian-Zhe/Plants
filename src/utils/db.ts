import { PlantItem } from '../types/plant';
import { INITIAL_PLANTS } from '../data/plantPresets';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  getDocs,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

const DB_NAME = 'BotanicaLogDB';
const DB_VERSION = 1;
const STORE_NAME = 'plants';
const LOCAL_STORAGE_BACKUP_KEY = 'botanicalog_plants_v1';
const PRESETS_CLEARED_FLAG = 'botanicalog_preset_deleted_v1';
const DIRTY_SYNC_FLAG = 'botanicalog_dirty_sync_v1';

let cachedDbPromise: Promise<IDBDatabase> | null = null;

export function hasPendingOfflineSync(): boolean {
  try {
    return typeof window !== 'undefined' && localStorage.getItem(DIRTY_SYNC_FLAG) === 'true';
  } catch {
    return false;
  }
}

export function markPendingOfflineSync(): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(DIRTY_SYNC_FLAG, 'true');
    }
  } catch {
    // ignore storage quota errors
  }
}

export function clearPendingOfflineSync(): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(DIRTY_SYNC_FLAG);
    }
  } catch {
    // ignore
  }
}

// Open or initialize IndexedDB (reuse single connection for fast reads/writes)
function openDB(): Promise<IDBDatabase> {
  if (cachedDbPromise) {
    return cachedDbPromise;
  }

  cachedDbPromise = new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      cachedDbPromise = null;
      reject(new Error('IndexedDB not supported'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const idb = (event.target as IDBOpenDBRequest).result;
      if (!idb.objectStoreNames.contains(STORE_NAME)) {
        const store = idb.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('family', 'family', { unique: false });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };

    request.onsuccess = () => {
      const dbInstance = request.result;
      dbInstance.onclose = () => {
        cachedDbPromise = null;
      };
      dbInstance.onversionchange = () => {
        dbInstance.close();
        cachedDbPromise = null;
      };
      resolve(dbInstance);
    };
    request.onerror = () => {
      cachedDbPromise = null;
      reject(request.error);
    };
  });

  return cachedDbPromise;
}

// Fallback localStorage operations (used ONLY when IndexedDB is unavailable)
function getLocalPlants(): PlantItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_BACKUP_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch (err) {
    console.error('Failed reading localStorage', err);
    return [];
  }
}

function saveLocalPlants(plants: PlantItem[]) {
  try {
    const safeCopy = plants.map((p) => ({
      ...p,
      images: p.images.slice(0, 3).map((img) => ({
        ...img,
        dataUrl: img.dataUrl.length > 300000 ? img.dataUrl.substring(0, 100) + '...[IDB_ONLY]' : img.dataUrl,
      })),
    }));
    localStorage.setItem(LOCAL_STORAGE_BACKUP_KEY, JSON.stringify(safeCopy));
  } catch (err) {
    console.warn('LocalStorage backup quota reached (IndexedDB holds full data)', err);
  }
}

// Clear heavy legacy localStorage mirror once IndexedDB is active so boot never stalls on localStorage parsing
function clearLegacyLocalMirror() {
  try {
    if (typeof window !== 'undefined' && localStorage.getItem(LOCAL_STORAGE_BACKUP_KEY)) {
      localStorage.removeItem(LOCAL_STORAGE_BACKUP_KEY);
    }
  } catch {
    // ignore
  }
}

// Load all plants from local cache/IndexedDB (fast readonly scan)
export async function getAllPlants(): Promise<PlantItem[]> {
  try {
    const idb = await openDB();

    return new Promise((resolve) => {
      const tx = idb.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();

      req.onsuccess = () => {
        const rawList = (req.result as PlantItem[]) || [];
        const cleanList: PlantItem[] = [];
        const staleIds: string[] = [];

        for (const item of rawList) {
          if (!item || !item.id || item.id.startsWith('preset-')) {
            if (item && item.id) {
              staleIds.push(item.id);
            }
          } else {
            cleanList.push(item);
          }
        }

        if (staleIds.length > 0) {
          // Clean up legacy preset entries asynchronously without blocking boot
          try {
            const delTx = idb.transaction(STORE_NAME, 'readwrite');
            const delStore = delTx.objectStore(STORE_NAME);
            for (const sid of staleIds) {
              delStore.delete(sid);
            }
          } catch {
            // ignore
          }
        }

        clearLegacyLocalMirror();
        localStorage.setItem(PRESETS_CLEARED_FLAG, 'true');
        resolve(cleanList);
      };

      req.onerror = () => {
        const fallback = getLocalPlants().filter((p) => p && p.id && !p.id.startsWith('preset-'));
        resolve(fallback);
      };
    });
  } catch (err) {
    console.warn('IndexedDB unavailable, falling back to LocalStorage', err);
    const fallback = getLocalPlants().filter((p) => p && p.id && !p.id.startsWith('preset-'));
    return fallback;
  }
}

// Deeply strip undefined values to prevent Firestore unsupported field value: undefined errors
function stripUndefined<T>(obj: T): T {
  if (obj === null || obj === undefined || typeof obj !== 'object') {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(stripUndefined) as unknown as T;
  }
  const clean: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      clean[key] = stripUndefined(value);
    }
  }
  return clean as T;
}

// Save or update single plant (to Local IndexedDB + optional Firebase Cloud)
export async function savePlant(plant: PlantItem, userUid?: string | null): Promise<void> {
  // 1. Save to local IndexedDB
  let idbSaved = false;
  try {
    const idb = await openDB();
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(plant);
    idbSaved = true;
  } catch (err) {
    console.warn('Error saving to IndexedDB', err);
  }

  if (!idbSaved) {
    const current = getLocalPlants().filter((p) => p.id !== plant.id);
    current.unshift(plant);
    saveLocalPlants(current);
  }

  // 2. If logged in with Firebase, sync to Firestore
  if (userUid) {
    const docPath = `users/${userUid}/plants/${plant.id}`;
    try {
      const payload = stripUndefined({
        ...plant,
        userId: userUid,
        updatedAt: plant.updatedAt || new Date().toISOString(),
      });
      await setDoc(doc(db, 'users', userUid, 'plants', plant.id), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, docPath);
    }
  } else {
    markPendingOfflineSync();
  }
}

// Delete single plant (from Local + optional Firebase Cloud)
export async function deletePlant(id: string, userUid?: string | null): Promise<void> {
  let idbDeleted = false;
  try {
    const idb = await openDB();
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    idbDeleted = true;
  } catch (err) {
    console.warn('Error deleting from IndexedDB', err);
  }

  if (!idbDeleted) {
    const current = getLocalPlants().filter((p) => p.id !== id);
    saveLocalPlants(current);
  }

  if (userUid) {
    const docPath = `users/${userUid}/plants/${id}`;
    try {
      await deleteDoc(doc(db, 'users', userUid, 'plants', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, docPath);
    }
  }
}

// Helper to deduplicate image arrays and guarantee image IDs
function deduplicateImages(images?: PlantItem['images']): PlantItem['images'] {
  if (!images || !Array.isArray(images)) return [];
  const seen = new Set<string>();
  const res: PlantItem['images'] = [];
  for (let idx = 0; idx < images.length; idx++) {
    const img = images[idx];
    if (!img || !img.dataUrl) continue;
    const imgId = img.id || `img-${idx}-${Math.random().toString(36).substr(2, 6)}`;
    const key = imgId || img.dataUrl.slice(0, 100);
    if (!seen.has(key)) {
      seen.add(key);
      res.push({
        ...img,
        id: imgId,
      });
    }
  }
  return res;
}

// Background mirror helper: updates IndexedDB without blocking the React UI update
async function mirrorCloudPlantsToIDB(cloudPlants: PlantItem[]): Promise<void> {
  try {
    const idb = await openDB();
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    for (const cp of cloudPlants) {
      store.put(cp);
    }
    clearLegacyLocalMirror();
  } catch (e) {
    console.warn('Failed caching cloud plants into IDB:', e);
    saveLocalPlants(cloudPlants);
  }
}

// Subscribe to real-time changes in Firestore when user is logged in
export function subscribeToCloudPlants(
  userUid: string,
  onUpdate: (plants: PlantItem[]) => void
): () => void {
  const collectionPath = `users/${userUid}/plants`;
  const plantsCol = collection(db, 'users', userUid, 'plants');
  let hasDeliveredInitial = false;

  return onSnapshot(
    plantsCol,
    (snapshot) => {
      // If initial cached snapshot was already delivered and server confirms 0 changes, skip redundant re-render & IDB write
      if (hasDeliveredInitial && !snapshot.metadata.fromCache && snapshot.docChanges().length === 0) {
        return;
      }

      const cloudPlants: PlantItem[] = [];
      snapshot.forEach((d) => {
        const p = d.data() as PlantItem;
        if (!d.id.startsWith('preset-') && !(p && p.id && p.id.startsWith('preset-')) && p && p.name) {
          cloudPlants.push(p);
        }
      });

      hasDeliveredInitial = true;

      // Immediately update UI without blocking on IndexedDB writes
      onUpdate(cloudPlants);

      // Persist local cache asynchronously in the background when synced from server or first load
      if (!snapshot.metadata.fromCache || snapshot.docChanges().length > 0) {
        void mirrorCloudPlantsToIDB(cloudPlants);
      }
    },
    (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
        handleFirestoreError(err, OperationType.LIST, collectionPath);
      }
      console.warn('Firestore plants subscription error/offline:', err);
    }
  );
}

// Upload existing local plants to cloud upon user login (Timestamp-aware Last-Write-Wins)
export async function syncLocalPlantsToCloud(userUid: string, localPlants: PlantItem[]): Promise<number> {
  if (!userUid || localPlants.length === 0) return 0;

  try {
    const existingSnap = await getDocs(collection(db, 'users', userUid, 'plants'));
    const cloudDocs = existingSnap.docs;
    const cloudById = new Map<string, PlantItem>();
    const cloudByName = new Map<string, { id: string; plant: PlantItem }>();
    const presetDocsToDelete: string[] = [];

    for (const d of cloudDocs) {
      if (d.id.startsWith('preset-')) {
        presetDocsToDelete.push(d.id);
        continue;
      }
      const p = d.data() as PlantItem;
      cloudById.set(d.id, p);
      if (p.name) {
        cloudByName.set(p.name.trim().toLowerCase(), { id: d.id, plant: p });
      }
    }

    // Clean any old preset docs from cloud
    if (presetDocsToDelete.length > 0) {
      const deleteBatch = writeBatch(db);
      for (const pid of presetDocsToDelete) {
        deleteBatch.delete(doc(db, 'users', userUid, 'plants', pid));
      }
      await deleteBatch.commit().catch(console.warn);
    }

    let syncedCount = 0;
    const batch = writeBatch(db);

    for (const plant of localPlants) {
      if (!plant.name) continue;
      // NEVER sync preset plants to cloud!
      if (plant.id.startsWith('preset-')) continue;

      const cleanName = plant.name.trim().toLowerCase();
      const matchById = cloudById.get(plant.id);
      const matchByName = cloudByName.get(cleanName);
      const cloudMatch = matchById || matchByName?.plant;
      const targetDocId = matchById ? plant.id : matchByName ? matchByName.id : plant.id;

      if (!cloudMatch) {
        // ONLY if the cloud database is completely empty (first-time onboarding), upload local plants.
        // If the user already has plants in cloud, un-matched local items are stale/deleted ghosts from previous sessions.
        if (cloudDocs.length === 0) {
          const docRef = doc(db, 'users', userUid, 'plants', targetDocId);
          batch.set(docRef, stripUndefined({
            ...plant,
            id: targetDocId,
            userId: userUid,
            updatedAt: plant.updatedAt || new Date().toISOString(),
          }));
          syncedCount++;
        }
      } else {
        // Plant exists: compare timestamps
        const localTime = new Date(plant.updatedAt || plant.createdAt || 0).getTime();
        const cloudTime = new Date(cloudMatch.updatedAt || cloudMatch.createdAt || 0).getTime();

        // If local update is newer than cloud (edited offline!), push the local update to cloud!
        if (localTime > cloudTime) {
          const docRef = doc(db, 'users', userUid, 'plants', targetDocId);
          batch.set(docRef, stripUndefined({
            ...plant,
            id: targetDocId,
            userId: userUid,
            updatedAt: plant.updatedAt || new Date().toISOString(),
          }), { merge: true });
          syncedCount++;
        }
      }
    }

    if (syncedCount > 0) {
      await batch.commit();
    }
    clearPendingOfflineSync();
    return syncedCount;
  } catch (err) {
    console.error('Error syncing local plants to cloud:', err);
    return 0;
  }
}

// Purge local cache and force re-fetch exclusively from cloud (one-click fix for stale/ghost data)
export async function purgeLocalCacheAndResyncCloud(userUid?: string | null): Promise<PlantItem[]> {
  try {
    const idb = await openDB();
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
  } catch (err) {
    console.warn('IDB clear error:', err);
  }

  localStorage.removeItem(LOCAL_STORAGE_BACKUP_KEY);
  localStorage.setItem(PRESETS_CLEARED_FLAG, 'true');

  if (!userUid) {
    return [];
  }

  // Fetch directly and exclusively from Firebase Firestore
  const snap = await getDocs(collection(db, 'users', userUid, 'plants'));
  const cloudPlants: PlantItem[] = [];
  const presetDocsToDelete: string[] = [];

  snap.forEach((d) => {
    if (d.id.startsWith('preset-')) {
      presetDocsToDelete.push(d.id);
    } else {
      const p = d.data() as PlantItem;
      if (p && p.name) {
        cloudPlants.push(p);
      }
    }
  });

  if (presetDocsToDelete.length > 0) {
    try {
      const deleteBatch = writeBatch(db);
      for (const pid of presetDocsToDelete) {
        deleteBatch.delete(doc(db, 'users', userUid, 'plants', pid));
      }
      await deleteBatch.commit();
    } catch (err) {
      console.warn('Failed deleting presets during resync:', err);
    }
  }

  // Save fresh cloud plants into IDB
  try {
    const idb = await openDB();
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const p of cloudPlants) {
      store.put(p);
    }
  } catch (err) {
    console.warn('IDB write error during resync:', err);
  }

  saveLocalPlants(cloudPlants);
  return cloudPlants;
}

// Clear all plants completely
export async function clearAllPlants(userUid?: string | null): Promise<void> {
  try {
    const idb = await openDB();
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
  } catch (err) {
    console.warn('Error clearing IndexedDB', err);
  }

  localStorage.removeItem(LOCAL_STORAGE_BACKUP_KEY);
  localStorage.setItem(PRESETS_CLEARED_FLAG, 'true');

  if (userUid) {
    try {
      const snap = await getDocs(collection(db, 'users', userUid, 'plants'));
      const batch = writeBatch(db);
      snap.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    } catch (err) {
      console.error('Error clearing cloud plants', err);
    }
  }
}

// Delete only preset plants (leaving user custom entries)
export async function deletePresetPlantsOnly(userUid?: string | null): Promise<PlantItem[]> {
  const current = await getAllPlants();
  const remaining = current.filter((p) => !p.id.startsWith('preset-'));

  try {
    const idb = await openDB();
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const p of current) {
      if (p.id.startsWith('preset-')) {
        store.delete(p.id);
      }
    }
  } catch (err) {
    console.warn('Error deleting presets from IDB', err);
  }

  saveLocalPlants(remaining);
  localStorage.setItem(PRESETS_CLEARED_FLAG, 'true');

  if (userUid) {
    try {
      const snap = await getDocs(collection(db, 'users', userUid, 'plants'));
      const batch = writeBatch(db);
      snap.forEach((d) => {
        if (d.id.startsWith('preset-')) {
          batch.delete(d.ref);
        }
      });
      await batch.commit();
    } catch (err) {
      console.error('Error deleting presets from cloud', err);
    }
  }

  return remaining;
}

// Load default 18 preset plants
export async function loadDefaultPresets(userUid?: string | null): Promise<PlantItem[]> {
  const current = await getAllPlants();
  const existingMap = new Map(current.map((p) => [p.id, p]));

  for (const preset of INITIAL_PLANTS) {
    existingMap.set(preset.id, preset);
  }

  const combined = Array.from(existingMap.values());

  try {
    const idb = await openDB();
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const preset of INITIAL_PLANTS) {
      store.put(preset);
    }
  } catch (err) {
    console.warn('Error loading presets to IDB', err);
  }

  saveLocalPlants(combined);
  localStorage.removeItem(PRESETS_CLEARED_FLAG);

  if (userUid) {
    try {
      const batch = writeBatch(db);
      for (const preset of INITIAL_PLANTS) {
        const docRef = doc(db, 'users', userUid, 'plants', preset.id);
        batch.set(docRef, {
          ...preset,
          userId: userUid,
          updatedAt: new Date().toISOString(),
        });
      }
      await batch.commit();
    } catch (err) {
      console.error('Error loading presets to cloud', err);
    }
  }

  return combined;
}

// Export all plants to JSON string (compatible with original format)
export async function exportPlantsJSON(currentPlants?: PlantItem[]): Promise<string> {
  const plants = currentPlants || (await getAllPlants());
  return JSON.stringify(
    {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      plantCount: plants.length,
      data: plants,
    },
    null,
    2
  );
}

// Import plants from JSON with intelligent deduplication by name and ID
export async function importPlantsJSON(
  jsonString: string,
  userUid?: string | null
): Promise<{ added: number; updated: number; total: number }> {
  try {
    const parsed = JSON.parse(jsonString);
    const incomingList: PlantItem[] = Array.isArray(parsed) ? parsed : parsed.data;
    if (!Array.isArray(incomingList)) {
      throw new Error('格式錯誤：無法讀取植物清單陣列');
    }

    // 1. Get all current existing plants (from IndexedDB / cache)
    const currentList = await getAllPlants();
    const existingById = new Map<string, PlantItem>();
    const existingByName = new Map<string, PlantItem>();

    for (const p of currentList) {
      if (p.id) existingById.set(p.id, p);
      if (p.name) existingByName.set(p.name.trim().toLowerCase(), p);
    }

    let addedCount = 0;
    let updatedCount = 0;
    const finalMap = new Map<string, PlantItem>();
    // Pre-populate with existing plants
    for (const p of currentList) {
      finalMap.set(p.id, p);
    }

    const cloudBatchOps: PlantItem[] = [];

    for (const incoming of incomingList) {
      if (!incoming || !incoming.name) continue;
      const cleanName = incoming.name.trim().toLowerCase();

      // Check match by ID or by normalized botanical name
      const matched = existingById.get(incoming.id) || existingByName.get(cleanName);

      if (matched) {
        // Exists: MERGE and update existing record (keep matched.id to prevent creating duplicate ID!)
        const incomingTime = new Date(incoming.updatedAt || incoming.createdAt || 0).getTime();
        const matchedTime = new Date(matched.updatedAt || matched.createdAt || 0).getTime();

        const merged: PlantItem = {
          ...matched,
          ...incoming,
          id: matched.id, // Retain original ID so we never create a duplicate document!
          images: deduplicateImages([...(incoming.images || []), ...(matched.images || [])]),
          updatedAt: incomingTime >= matchedTime ? (incoming.updatedAt || new Date().toISOString()) : matched.updatedAt,
        };

        finalMap.set(matched.id, merged);
        existingByName.set(cleanName, merged);
        cloudBatchOps.push(merged);
        updatedCount++;
      } else {
        // Brand new plant: ensure valid unique ID
        const newId = incoming.id || `plant-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const fresh: PlantItem = {
          ...incoming,
          id: newId,
          images: deduplicateImages(incoming.images),
          updatedAt: incoming.updatedAt || new Date().toISOString(),
        };
        finalMap.set(newId, fresh);
        existingById.set(newId, fresh);
        existingByName.set(cleanName, fresh);
        cloudBatchOps.push(fresh);
        addedCount++;
      }
    }

    const mergedList = Array.from(finalMap.values());

    // 2. Write to local IndexedDB
    let idbSaved = false;
    try {
      const idb = await openDB();
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const p of mergedList) {
        store.put(p);
      }
      idbSaved = true;
      clearLegacyLocalMirror();
    } catch (err) {
      console.warn('IDB write error on import:', err);
    }

    if (!idbSaved) {
      saveLocalPlants(mergedList);
    }

    // 3. If logged in with Firebase, sync updated & added plants to Firestore
    if (userUid && cloudBatchOps.length > 0) {
      const chunkSize = 400;
      for (let i = 0; i < cloudBatchOps.length; i += chunkSize) {
        const chunk = cloudBatchOps.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        for (const p of chunk) {
          const docRef = doc(db, 'users', userUid, 'plants', p.id);
          batch.set(docRef, stripUndefined({
            ...p,
            userId: userUid,
            updatedAt: p.updatedAt || new Date().toISOString(),
          }), { merge: true });
        }
        await batch.commit();
      }
    } else if (!userUid) {
      markPendingOfflineSync();
    }

    return { added: addedCount, updated: updatedCount, total: mergedList.length };
  } catch (err) {
    throw new Error('匯入失敗：' + (err instanceof Error ? err.message : String(err)));
  }
}

// Clean up any existing duplicates in database by matching normalized botanical name
export async function deduplicateAllPlants(userUid?: string | null): Promise<number> {
  const all = await getAllPlants();
  const nameGroups = new Map<string, PlantItem[]>();

  for (const p of all) {
    const key = (p.name || '').trim().toLowerCase();
    if (!key) continue;
    const list = nameGroups.get(key) || [];
    list.push(p);
    nameGroups.set(key, list);
  }

  const idsToDelete: string[] = [];
  const itemsToKeep: PlantItem[] = [];

  for (const [, group] of nameGroups.entries()) {
    if (group.length === 1) {
      itemsToKeep.push(group[0]);
    } else {
      // Sort: latest updatedAt or richest data first
      group.sort((a, b) => {
        const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
        const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
        if (timeB !== timeA) return timeB - timeA;
        return (b.images?.length || 0) - (a.images?.length || 0);
      });

      const best = group[0];
      const allImages = group.flatMap((g) => g.images || []);
      best.images = deduplicateImages(allImages);
      itemsToKeep.push(best);

      // Other IDs are marked for deletion
      for (let i = 1; i < group.length; i++) {
        idsToDelete.push(group[i].id);
      }
    }
  }

  if (idsToDelete.length === 0) return 0;

  // 1. Delete from local IndexedDB
  try {
    const idb = await openDB();
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const id of idsToDelete) {
      store.delete(id);
    }
    for (const item of itemsToKeep) {
      store.put(item);
    }
  } catch (err) {
    console.warn('IDB dedup error:', err);
  }

  saveLocalPlants(itemsToKeep);

  // 2. Delete from cloud Firestore if logged in
  if (userUid && idsToDelete.length > 0) {
    try {
      const batch = writeBatch(db);
      for (const id of idsToDelete) {
        batch.delete(doc(db, 'users', userUid, 'plants', id));
      }
      await batch.commit();
    } catch (err) {
      console.warn('Cloud dedup deletion error:', err);
    }
  }

  return idsToDelete.length;
}

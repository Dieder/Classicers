import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { OFFICIAL_CATAN_MAPS } from './maps';
import { CATAN_ADMIN_EMAIL, type CatanMapDefinition } from './types';

export function isCatanAdmin(user: User | null | undefined): boolean {
  if (!user) return false;
  const target = CATAN_ADMIN_EMAIL.trim().toLowerCase();
  if (user.email?.trim().toLowerCase() === target) return true;
  return Boolean(user.providerData?.some((p) => p.email?.trim().toLowerCase() === target));
}

/**
 * Fetches all custom/overridden EarlyExplorers maps from Firestore and merges them with the
 * built-in official rulebook maps (Firestore entries override matching IDs).
 */
export async function fetchAllCatanMaps(): Promise<CatanMapDefinition[]> {
  const byId = new Map<string, CatanMapDefinition>();
  for (const m of OFFICIAL_CATAN_MAPS) {
    byId.set(m.id, { ...m, isCustom: false });
  }

  try {
    const snap = await getDocs(collection(db, 'catanMaps'));
    for (const d of snap.docs) {
      const data = d.data() as Partial<CatanMapDefinition>;
      if (data && data.id && data.name && Array.isArray(data.hexes) && Array.isArray(data.harbors)) {
        byId.set(data.id, {
          id: data.id,
          name: data.name,
          description: data.description ?? '',
          category: data.category ?? 'custom',
          targetVp: data.targetVp ?? 10,
          hasShips: Boolean(data.hasShips),
          hasPirate: Boolean(data.hasPirate),
          foreignIslandBonus: data.foreignIslandBonus ?? 0,
          allowRandomize: data.allowRandomize ?? true,
          hexes: data.hexes,
          harbors: data.harbors,
          updatedBy: data.updatedBy,
          isCustom: !OFFICIAL_CATAN_MAPS.some((o) => o.id === data.id),
        });
      }
    }
  } catch {
    // Fallback cleanly to built-in official maps when offline or before rules deploy
  }

  return Array.from(byId.values());
}

export async function saveCatanMap(map: CatanMapDefinition, user: User): Promise<void> {
  if (!isCatanAdmin(user)) {
    throw new Error('Only the administrator can edit predefined EarlyExplorers maps.');
  }
  const cleanId = map.id.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase().slice(0, 64);
  const path = `catanMaps/${cleanId}`;
  try {
    await setDoc(doc(db, 'catanMaps', cleanId), {
      id: cleanId,
      name: map.name.trim().slice(0, 80),
      description: map.description.trim().slice(0, 280),
      category: map.category,
      targetVp: Math.min(20, Math.max(6, Math.round(map.targetVp))),
      hasShips: Boolean(map.hasShips),
      hasPirate: Boolean(map.hasPirate),
      foreignIslandBonus: Math.min(4, Math.max(0, Math.round(map.foreignIslandBonus ?? 0))),
      allowRandomize: Boolean(map.allowRandomize ?? true),
      hexes: map.hexes.map((h) => ({
        q: h.q,
        r: h.r,
        terrain: h.terrain,
        number: h.randomNumber ? null : (h.number ?? null),
        randomNumber: Boolean(h.randomNumber),
        hidden: Boolean(h.hidden),
        hasRobber: Boolean(h.hasRobber),
        hasPirate: Boolean(h.hasPirate),
        islandId: h.islandId ?? 0,
      })),
      harbors: map.harbors.map((hb) => ({
        q: hb.q,
        r: hb.r,
        dir: hb.dir,
        kind: hb.kind,
      })),
      updatedBy: user.email ?? '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCatanMap(mapId: string, user: User): Promise<void> {
  if (!isCatanAdmin(user)) {
    throw new Error('Only the administrator can delete predefined EarlyExplorers maps.');
  }
  const path = `catanMaps/${mapId}`;
  try {
    await deleteDoc(doc(db, 'catanMaps', mapId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

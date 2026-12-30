import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Copy,
  Eye,
  EyeOff,
  MousePointerClick,
  PencilRuler,
  Plus,
  RotateCcw,
  Save,
  Anchor,
  Trash2,
  X,
} from 'lucide-react';
import { CatanBoard } from './EarlyExplorersBoard';
import { ResourceIcon } from './ResourceIcon';
import { OFFICIAL_CATAN_MAPS } from './maps';
import { deleteCatanMap, isCatanAdmin, saveCatanMap } from './mapStorage';
import { HEX_DIRS, hexKey } from './topology';
import {
  TERRAIN_LABELS,
  VALID_YIELD_NUMBERS,
  type CatanHarborKind,
  type CatanMapCategory,
  type CatanMapDefinition,
  type CatanMapHex,
  type CatanTerrain,
} from './types';

interface CatanMapEditorProps {
  user: User;
  maps: CatanMapDefinition[];
  readOnly?: boolean;
  initialMapId?: string;
  onMapsChanged: () => Promise<void>;
  onClose: () => void;
}

type EditorTool = 'inspect' | 'harbor';

const TERRAINS: { id: CatanTerrain; swatch: string }[] = [
  { id: 'hills', swatch: '#C85A32' },
  { id: 'forest', swatch: '#2F6B32' },
  { id: 'mountains', swatch: '#6E6B78' },
  { id: 'fields', swatch: '#D7A421' },
  { id: 'pasture', swatch: '#6CA843' },
  { id: 'desert', swatch: '#D9BC84' },
  { id: 'gold', swatch: '#E5CE6B' },
  { id: 'sea', swatch: '#1D8AD6' },
  { id: 'fog', swatch: '#C9B99A' },
];

const HARBOR_OPTIONS: (CatanHarborKind | 'remove')[] = [
  'generic',
  'brick',
  'lumber',
  'ore',
  'grain',
  'wool',
  'remove',
];

function createEmptyRing(radius: number, defaultTerrain: CatanTerrain): CatanMapHex[] {
  const out: CatanMapHex[] = [];
  for (let r = -radius; r <= radius; r++) {
    const qMin = Math.max(-radius, -radius - r);
    const qMax = Math.min(radius, radius - r);
    for (let q = qMin; q <= qMax; q++) {
      out.push({
        q,
        r,
        terrain: q === 0 && r === 0 ? 'desert' : defaultTerrain,
        number: q === 0 && r === 0 ? null : 6,
        randomNumber: q === 0 && r === 0 ? false : true,
        hidden: false,
        hasRobber: q === 0 && r === 0,
        islandId: 0,
      });
    }
  }
  return out;
}

function cloneMap(m: CatanMapDefinition): CatanMapDefinition {
  return {
    ...m,
    hexes: m.hexes.map((h) => ({ ...h })),
    harbors: m.harbors.map((hb) => ({ ...hb })),
  };
}

export const CatanMapEditor: React.FC<CatanMapEditorProps> = ({
  user,
  maps,
  readOnly = false,
  initialMapId,
  onMapsChanged,
  onClose,
}) => {
  const canEdit = isCatanAdmin(user);
  const [viewMode, setViewMode] = useState<'edit' | 'readonly'>(
    !canEdit || readOnly ? 'readonly' : 'edit',
  );
  const isReadOnly = !canEdit || viewMode === 'readonly';

  const initialMap = maps.find((m) => m.id === initialMapId) ?? maps[0];
  const [draft, setDraft] = useState<CatanMapDefinition>(() =>
    initialMap
      ? cloneMap(initialMap)
      : {
          id: 'new-island',
          name: 'New Island',
          description: '',
          category: 'custom',
          targetVp: 10,
          hasShips: false,
          hasPirate: false,
          foreignIslandBonus: 0,
          allowRandomize: true,
          hexes: createEmptyRing(2, 'pasture'),
          harbors: [],
          isCustom: true,
        },
  );
  const [tool, setTool] = useState<EditorTool>('inspect');
  const [selectedCoords, setSelectedCoords] = useState<{ q: number; r: number } | null>(() => {
    const first = initialMap?.hexes[0];
    return first ? { q: first.q, r: first.r } : { q: 0, r: 0 };
  });
  const [activeHarbor, setActiveHarbor] = useState<CatanHarborKind | 'remove'>('generic');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isOfficialId = OFFICIAL_CATAN_MAPS.some((o) => o.id === draft.id);
  const selectedHexKey = selectedCoords ? hexKey(selectedCoords.q, selectedCoords.r) : null;
  const selectedHex = useMemo(
    () =>
      selectedCoords
        ? draft.hexes.find((h) => h.q === selectedCoords.q && h.r === selectedCoords.r) ?? null
        : null,
    [draft.hexes, selectedCoords],
  );

  const adjacentRedWarnings = useMemo(() => {
    const byKey = new Map(draft.hexes.map((h) => [hexKey(h.q, h.r), h]));
    const seen = new Set<string>();
    let count = 0;
    for (const h of draft.hexes) {
      if (h.randomNumber || (h.number !== 6 && h.number !== 8)) continue;
      for (const d of HEX_DIRS) {
        const nb = byKey.get(hexKey(h.q + d.q, h.r + d.r));
        if (nb && !nb.randomNumber && (nb.number === 6 || nb.number === 8)) {
          const pair = [hexKey(h.q, h.r), hexKey(nb.q, nb.r)].sort().join('|');
          if (!seen.has(pair)) {
            seen.add(pair);
            count++;
          }
        }
      }
    }
    return count;
  }, [draft.hexes]);

  const missingTokenCount = useMemo(
    () =>
      draft.hexes.filter(
        (h) =>
          h.terrain !== 'sea' &&
          h.terrain !== 'fog' &&
          h.terrain !== 'desert' &&
          !h.randomNumber &&
          h.number === null,
      ).length,
    [draft.hexes],
  );

  const updateSelectedHex = (updater: (hex: CatanMapHex) => CatanMapHex) => {
    if (isReadOnly || !selectedCoords) return;
    setStatusMsg(null);
    setErrorMsg(null);
    setDraft((prev) => ({
      ...prev,
      hexes: prev.hexes.map((h) =>
        h.q === selectedCoords.q && h.r === selectedCoords.r ? updater({ ...h }) : h,
      ),
    }));
  };

  const handleHexClick = (q: number, r: number) => {
    setStatusMsg(null);
    setErrorMsg(null);
    const exists = draft.hexes.some((h) => h.q === q && h.r === r);
    if (!exists && !isReadOnly) {
      setDraft((prev) => ({
        ...prev,
        hexes: [
          ...prev.hexes,
          { q, r, terrain: 'sea', number: null, randomNumber: false, hidden: false, islandId: 0 },
        ],
      }));
    }
    setSelectedCoords({ q, r });
  };

  const handleRemoveSelectedHex = () => {
    if (isReadOnly || !selectedCoords) return;
    setDraft((prev) => ({
      ...prev,
      hexes: prev.hexes.filter((h) => !(h.q === selectedCoords.q && h.r === selectedCoords.r)),
      harbors: prev.harbors.filter((hb) => !(hb.q === selectedCoords.q && hb.r === selectedCoords.r)),
    }));
    setSelectedCoords(null);
  };

  const handleEdgeClick = (q: number, r: number, dir: number) => {
    if (isReadOnly) return;
    setDraft((prev) => {
      const rest = prev.harbors.filter((hb) => !(hb.q === q && hb.r === r && hb.dir === dir));
      if (activeHarbor === 'remove') return { ...prev, harbors: rest };
      return { ...prev, harbors: [...rest, { q, r, dir, kind: activeHarbor }] };
    });
    setStatusMsg(
      activeHarbor === 'remove'
        ? 'Removed harbor.'
        : `Placed ${activeHarbor === 'generic' ? '3:1 Any' : `2:1 ${activeHarbor}`} harbor.`,
    );
    setErrorMsg(null);
  };

  const handleSetRobberHere = () => {
    if (isReadOnly || !selectedCoords) return;
    setDraft((prev) => ({
      ...prev,
      hexes: prev.hexes.map((h) => ({
        ...h,
        hasRobber: h.q === selectedCoords.q && h.r === selectedCoords.r,
      })),
    }));
  };

  const handleSetPirateHere = () => {
    if (isReadOnly || !selectedCoords) return;
    setDraft((prev) => ({
      ...prev,
      hexes: prev.hexes.map((h) => ({
        ...h,
        hasPirate: h.q === selectedCoords.q && h.r === selectedCoords.r,
      })),
    }));
  };

  const handleNewMap = (variant: 'base' | 'seafarers') => {
    if (isReadOnly) return;
    const slug = `custom-${Date.now().toString(36)}`;
    const hexes = createEmptyRing(variant === 'base' ? 2 : 3, variant === 'base' ? 'fields' : 'sea');
    setDraft({
      id: slug,
      name: variant === 'base' ? 'New Base Island' : 'New Sea Expeditions Map',
      description: variant === 'base' ? 'Custom 19-hex EarlyExplorers island.' : 'Custom Sea Expeditions archipelago.',
      category: 'custom',
      targetVp: variant === 'base' ? 10 : 13,
      hasShips: variant === 'seafarers',
      hasPirate: variant === 'seafarers',
      foreignIslandBonus: variant === 'seafarers' ? 2 : 0,
      allowRandomize: true,
      hexes,
      harbors: [],
      isCustom: true,
    });
    setSelectedCoords({ q: 0, r: 0 });
    setStatusMsg('Created new draft map. Select any tile to edit and click Save.');
    setErrorMsg(null);
  };

  const handleDuplicate = () => {
    if (isReadOnly) return;
    const slug = `${draft.id}-copy-${Date.now().toString(36).slice(-4)}`;
    setDraft({
      ...cloneMap(draft),
      id: slug,
      name: `${draft.name} (Copy)`,
      category: 'custom',
      isCustom: true,
    });
    setStatusMsg('Duplicated map as a new custom entry.');
  };

  const handleSave = async () => {
    if (isReadOnly) return;
    if (!draft.name.trim()) {
      setErrorMsg('Please enter a map name.');
      return;
    }
    if (draft.hexes.length < 3) {
      setErrorMsg('Map needs at least 3 hex tiles.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await saveCatanMap(draft, user);
      await onMapsChanged();
      setStatusMsg(`Saved "${draft.name}" to the map library.`);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to save map.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOrReset = async () => {
    if (isReadOnly) return;
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await deleteCatanMap(draft.id, user);
      await onMapsChanged();
      const official = OFFICIAL_CATAN_MAPS.find((o) => o.id === draft.id);
      if (official) {
        setDraft(cloneMap(official));
        setStatusMsg(`Reset "${official.name}" back to official rulebook layout.`);
      } else {
        const next = maps.find((m) => m.id !== draft.id) ?? OFFICIAL_CATAN_MAPS[0];
        setDraft(cloneMap(next));
        setStatusMsg('Deleted custom map.');
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not delete map.');
    } finally {
      setSaving(false);
    }
  };

  const desertCount = draft.hexes.filter((h) => h.terrain === 'desert').length;
  const hiddenCount = draft.hexes.filter((h) => h.hidden).length;
  const randomCount = draft.hexes.filter((h) => h.randomNumber).length;
  const landCount = draft.hexes.filter((h) => h.terrain !== 'sea' && h.terrain !== 'fog').length;
  const isProducingSelected =
    selectedHex &&
    selectedHex.terrain !== 'sea' &&
    selectedHex.terrain !== 'fog' &&
    selectedHex.terrain !== 'desert';

  return (
    <div className="fixed inset-0 z-50 bg-[#1B120B]/95 backdrop-blur-sm flex flex-col text-[#2B2014]">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#8C1D18] text-[#FBF2D5] border-b-2 border-[#C89D3C] shrink-0">
        <div>
          <h2 className="font-serif font-bold text-lg leading-tight flex items-center gap-2">
            {isReadOnly ? <Eye className="w-4 h-4 text-[#F5D042]" /> : <PencilRuler className="w-4 h-4 text-[#F5D042]" />}
            EarlyExplorers Map {isReadOnly ? 'Viewer (Read-Only)' : 'Editor (Admin)'}
          </h2>
          <p className="text-xs text-[#F4D996]">
            {canEdit
              ? `Signed in as ${user.email} · Toggle Edit / Read-Only Preview anytime`
              : 'Read-only preview of all EarlyExplorers boards'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canEdit && (
            <div className="inline-flex rounded-lg bg-[#5A110E] p-0.5 border border-[#C89D3C]/50">
              <button
                type="button"
                onClick={() => setViewMode('edit')}
                className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                  viewMode === 'edit' ? 'bg-[#E4B33C] text-[#2B1D0B]' : 'text-[#F5DFAA] hover:text-white'
                }`}
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => setViewMode('readonly')}
                className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                  viewMode === 'readonly' ? 'bg-[#E4B33C] text-[#2B1D0B]' : 'text-[#F5DFAA] hover:text-white'
                }`}
              >
                Read-Only
              </button>
            </div>
          )}

          {!isReadOnly && (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E4B33C] hover:bg-[#F0C554] text-[#2B1D0B] font-bold text-sm shadow cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Map'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-[#6D1410] hover:bg-[#57100D] text-[#FBF2D5] cursor-pointer"
            aria-label="Close map editor"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: Map library */}
        <aside className="w-full lg:w-60 bg-[#F3E5BF] border-b lg:border-b-0 lg:border-r-2 border-[#C2A05B] flex flex-col max-h-44 lg:max-h-none overflow-y-auto shrink-0">
          {!isReadOnly && (
            <div className="p-2.5 border-b border-[#D2B679] space-y-1.5">
              <button
                type="button"
                onClick={() => handleNewMap('base')}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-[#2E6B31] hover:bg-[#255928] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> New Base (19 hex)
              </button>
              <button
                type="button"
                onClick={() => handleNewMap('seafarers')}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-[#0F69A8] hover:bg-[#0B558A] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> New Sea Expeditions (37 hex)
              </button>
            </div>
          )}
          <div className="p-2 space-y-1 flex-1 overflow-y-auto">
            {maps.map((m) => {
              const active = m.id === draft.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    const cloned = cloneMap(m);
                    setDraft(cloned);
                    setSelectedCoords(cloned.hexes[0] ? { q: cloned.hexes[0].q, r: cloned.hexes[0].r } : null);
                    setStatusMsg(null);
                    setErrorMsg(null);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#8C1D18] text-[#FBF2D5] font-bold shadow'
                      : 'hover:bg-[#E7D4A1] text-[#352618]'
                  }`}
                >
                  <div className="truncate">{m.name}</div>
                  <div className={`text-[10px] ${active ? 'text-[#F5D689]' : 'text-[#6D5533]'}`}>
                    {m.category} · {m.hexes.length} hex · {m.targetVp} VP
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Center: Live SVG Board Canvas */}
        <main className="flex-1 min-h-0 flex flex-col p-3 bg-[#1F3A52] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs text-[#F4E6C1]">
            <div className="flex flex-wrap items-center gap-2.5">
              <span><strong>{landCount}</strong> land</span>
              <span><strong>{desertCount}</strong> desert</span>
              <span><strong>{hiddenCount}</strong> hidden</span>
              <span><strong>{randomCount}</strong> random (?)</span>
              <span><strong>{draft.harbors.length}</strong> harbors</span>
              {missingTokenCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 border border-sky-400/50">
                  {missingTokenCount} auto-filled at start
                </span>
              )}
              {adjacentRedWarnings > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/50">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {adjacentRedWarnings} adjacent 6/8
                </span>
              )}
            </div>
            {!isReadOnly && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTool((cur) => (cur === 'harbor' ? 'inspect' : 'harbor'))}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                    tool === 'harbor'
                      ? 'bg-[#E4B33C] text-[#2B1D0B]'
                      : 'bg-[#335A7E] hover:bg-[#3F6D96] text-white'
                  }`}
                >
                  <Anchor className="w-3.5 h-3.5" />
                  {tool === 'harbor' ? 'Harbor Mode ON' : 'Harbors'}
                </button>
                <button
                  type="button"
                  onClick={handleDuplicate}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#335A7E] hover:bg-[#3F6D96] text-white cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Duplicate
                </button>
                <button
                  type="button"
                  onClick={handleDeleteOrReset}
                  disabled={saving}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#8C1D18] hover:bg-[#701612] text-white cursor-pointer disabled:opacity-50"
                >
                  {isOfficialId ? <RotateCcw className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                  {isOfficialId ? 'Reset' : 'Delete'}
                </button>
              </div>
            )}
          </div>

          {(statusMsg || errorMsg) && (
            <div
              className={`mb-2 px-3 py-1.5 rounded-lg text-xs font-medium ${
                errorMsg
                  ? 'bg-red-900/70 text-red-100 border border-red-400/50'
                  : 'bg-emerald-900/70 text-emerald-100 border border-emerald-400/50'
              }`}
            >
              {errorMsg ?? statusMsg}
            </div>
          )}

          <div className="flex-1 min-h-0 flex items-center justify-center">
            <CatanBoard
              mapDefinition={draft}
              editorMode
              showIslandIds
              selectedHexKey={selectedHexKey}
              editorHarborMode={!isReadOnly && tool === 'harbor'}
              onEditorHexClick={handleHexClick}
              onEditorEdgeClick={handleEdgeClick}
            />
          </div>
          <p className="text-center text-[11px] text-[#DCE9F5]/80 mt-1">
            {isReadOnly
              ? 'Read-only view: click any tile to inspect its terrain, yield token, and hidden status.'
              : tool === 'harbor'
                ? 'Click any yellow coastal edge dot to place or remove a harbor pier.'
                : 'Click any hex tile (or a dashed outer slot) to select and edit it on the right.'}
          </p>
        </main>

        {/* Right: Selected Tile Inspector + Harbor Tool + Map Settings */}
        <aside className="w-full lg:w-80 bg-[#F8EED3] border-t lg:border-t-0 lg:border-l-2 border-[#C2A05B] overflow-y-auto p-3.5 space-y-4 shrink-0">
          {/* Selected Tile Inspector */}
          <section className="space-y-2.5 bg-[#FFFDF5] border border-[#D2B679] rounded-xl p-3">
            <div className="flex items-center justify-between border-b border-[#E5D4A8] pb-1.5">
              <h3 className="font-serif font-bold text-sm text-[#5C3A16] flex items-center gap-1.5">
                <MousePointerClick className="w-4 h-4 text-[#8C1D18]" />
                Selected Tile
              </h3>
              {selectedHex && (
                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#EFE0B5] text-[#5C3A16]">
                  ({selectedHex.q}, {selectedHex.r})
                </span>
              )}
            </div>

            {!selectedHex ? (
              <p className="text-xs text-[#6A5337]">Click any tile on the board to inspect or edit it.</p>
            ) : (
              <div className="space-y-3 text-xs">
                {/* Pick Terrain */}
                <div className="space-y-1.5">
                  <div className="font-bold text-[#5C3A16]">Terrain</div>
                  <div className="grid grid-cols-3 gap-1">
                    {TERRAINS.map((ter) => {
                      const active = selectedHex.terrain === ter.id;
                      return (
                        <button
                          key={ter.id}
                          type="button"
                          disabled={isReadOnly}
                          onClick={() =>
                            updateSelectedHex((h) => {
                              const next: CatanMapHex = { ...h, terrain: ter.id };
                              if (ter.id === 'sea' || ter.id === 'fog' || ter.id === 'desert') {
                                next.number = null;
                                next.randomNumber = false;
                              } else if (next.number === null && !next.randomNumber) {
                                next.randomNumber = true;
                              }
                              return next;
                            })
                          }
                          className={`px-1.5 py-1.5 rounded-lg text-[10px] font-bold border flex items-center gap-1 transition-all ${
                            active
                              ? 'bg-[#8C1D18] text-[#FBF2D5] border-[#5D120F] ring-1 ring-[#C89D3C]'
                              : 'bg-white text-[#352618] border-[#CDB27A] hover:bg-[#F3E5BF]'
                          } ${isReadOnly ? 'cursor-default opacity-80' : 'cursor-pointer'}`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/25 shrink-0"
                            style={{ backgroundColor: ter.swatch }}
                          />
                          <span className="truncate">{TERRAIN_LABELS[ter.id].split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Hide per tile */}
                <label
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border ${
                    selectedHex.hidden
                      ? 'bg-slate-800 text-slate-100 border-slate-600'
                      : 'bg-[#F8EED3]/60 text-[#352618] border-[#CDB27A]'
                  } ${isReadOnly ? 'cursor-default' : 'cursor-pointer'}`}
                >
                  <span className="flex items-center gap-1.5 font-bold">
                    {selectedHex.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    Hide tile (until explored)
                  </span>
                  <input
                    type="checkbox"
                    disabled={isReadOnly}
                    checked={Boolean(selectedHex.hidden)}
                    onChange={(e) =>
                      updateSelectedHex((h) => ({ ...h, hidden: e.target.checked }))
                    }
                  />
                </label>

                {/* Yield number picker including ? random */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#5C3A16]">Yield Number</span>
                    <span className="text-[10px] font-semibold text-[#6A5337]">
                      {selectedHex.randomNumber
                        ? 'Random (2–12)'
                        : selectedHex.number !== null
                          ? `Fixed: ${selectedHex.number}`
                          : 'None'}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    <button
                      type="button"
                      disabled={isReadOnly || !isProducingSelected}
                      onClick={() =>
                        updateSelectedHex((h) => ({ ...h, randomNumber: true, number: null }))
                      }
                      className={`py-1.5 rounded-lg font-serif font-extrabold text-sm border transition-all disabled:opacity-40 ${
                        selectedHex.randomNumber
                          ? 'bg-[#B45309] text-white border-[#78350F] shadow'
                          : 'bg-[#FEF3C7] text-[#9A3412] border-[#F59E0B] hover:bg-[#FDE68A]'
                      } ${isReadOnly ? 'cursor-default' : 'cursor-pointer'}`}
                      title="Random yield number from 2, 3, 4, 5, 6, 8, 9, 10, 11, 12"
                    >
                      ?
                    </button>
                    {VALID_YIELD_NUMBERS.map((n) => {
                      const active = !selectedHex.randomNumber && selectedHex.number === n;
                      const hot = n === 6 || n === 8;
                      return (
                        <button
                          key={n}
                          type="button"
                          disabled={isReadOnly || !isProducingSelected}
                          onClick={() =>
                            updateSelectedHex((h) => ({ ...h, number: n, randomNumber: false }))
                          }
                          className={`py-1.5 rounded-lg font-serif font-bold text-xs border transition-all disabled:opacity-40 ${
                            active
                              ? 'bg-[#8C1D18] text-[#FBF2D5] border-[#5D120F]'
                              : hot
                                ? 'bg-white text-[#C62828] border-[#CDB27A] hover:bg-[#F3E5BF]'
                                : 'bg-white text-[#352618] border-[#CDB27A] hover:bg-[#F3E5BF]'
                          } ${isReadOnly ? 'cursor-default' : 'cursor-pointer'}`}
                        >
                          {n}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() =>
                        updateSelectedHex((h) => ({ ...h, number: null, randomNumber: false }))
                      }
                      className={`py-1.5 rounded-lg font-bold text-xs border disabled:opacity-40 ${
                        !selectedHex.randomNumber && selectedHex.number === null
                          ? 'bg-[#475569] text-white border-[#1E293B]'
                          : 'bg-white text-[#64748B] border-[#CDB27A]'
                      } ${isReadOnly ? 'cursor-default' : 'cursor-pointer'}`}
                    >
                      —
                    </button>
                  </div>
                </div>

                {/* Island ID */}
                <div className="space-y-1">
                  <div className="font-bold text-[#5C3A16]">Island Group</div>
                  <div className="flex items-center gap-1">
                    {[0, 1, 2, 3, 4].map((id) => (
                      <button
                        key={id}
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => updateSelectedHex((h) => ({ ...h, islandId: id }))}
                        className={`flex-1 py-1 rounded text-[11px] font-bold border ${
                          (selectedHex.islandId ?? 0) === id
                            ? 'bg-[#1E293B] text-[#FDE047] border-[#0F172A]'
                            : 'bg-white text-[#352618] border-[#CDB27A]'
                        } ${isReadOnly ? 'cursor-default' : 'cursor-pointer'}`}
                      >
                        {id === 0 ? 'Main' : `I${id}`}
                      </button>
                    ))}
                  </div>
                </div>

                {!isReadOnly && (
                  <div className="grid grid-cols-3 gap-1 pt-1 border-t border-[#E5D4A8]">
                    <button
                      type="button"
                      onClick={handleSetRobberHere}
                      className={`py-1.5 rounded text-[10px] font-bold border cursor-pointer ${
                        selectedHex.hasRobber
                          ? 'bg-[#334155] text-white border-[#0F172A]'
                          : 'bg-white text-[#352618] border-[#CDB27A]'
                      }`}
                    >
                      Robber
                    </button>
                    <button
                      type="button"
                      onClick={handleSetPirateHere}
                      className={`py-1.5 rounded text-[10px] font-bold border cursor-pointer ${
                        selectedHex.hasPirate
                          ? 'bg-[#0F172A] text-[#FDE047] border-[#0F172A]'
                          : 'bg-white text-[#352618] border-[#CDB27A]'
                      }`}
                    >
                      Pirate
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveSelectedHex}
                      className="py-1.5 rounded text-[10px] font-bold border bg-red-50 text-red-800 border-red-300 hover:bg-red-100 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Trade Harbor Placement (Always visible when editing) */}
          {!isReadOnly && (
            <section className="space-y-2.5 bg-[#FFFDF5] border-2 border-[#0F69A8]/40 rounded-xl p-3">
              <div className="flex items-center justify-between border-b border-[#E5D4A8] pb-1.5">
                <h3 className="font-serif font-bold text-sm text-[#0F4D7A] flex items-center gap-1.5">
                  <Anchor className="w-4 h-4 text-[#0F69A8]" />
                  Trade Harbors ({draft.harbors.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setTool((cur) => (cur === 'harbor' ? 'inspect' : 'harbor'))}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                    tool === 'harbor'
                      ? 'bg-[#E4B33C] text-[#2B1D0B]'
                      : 'bg-[#0F69A8] text-white'
                  }`}
                >
                  {tool === 'harbor' ? 'Active' : 'Enable Dots'}
                </button>
              </div>
              <p className="text-[11px] text-[#5C4326] leading-snug">
                Pick a harbor below, then click any glowing coastal edge dot on the board (or an edge of the selected tile).
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {HARBOR_OPTIONS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setActiveHarbor(k);
                      setTool('harbor');
                    }}
                    className={`px-2 py-1.5 rounded-lg text-xs font-bold border cursor-pointer capitalize inline-flex items-center justify-center gap-1 ${
                      activeHarbor === k && tool === 'harbor'
                        ? 'bg-[#0F69A8] text-white border-[#094772] ring-1 ring-[#E4B33C]'
                        : 'bg-white text-[#352618] border-[#CDB27A] hover:bg-[#E8F1F8]'
                    }`}
                  >
                    {k !== 'generic' && k !== 'remove' && <ResourceIcon resource={k} size={15} />}
                    <span>{k === 'generic' ? '3:1 Any' : k === 'remove' ? 'Remove' : `2:1 ${k}`}</span>
                  </button>
                ))}
              </div>
              {selectedHex && selectedHex.terrain !== 'sea' && selectedHex.terrain !== 'fog' && (
                <div className="pt-2 border-t border-[#E5D4A8] space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#5C3A16]">
                    Edges on tile ({selectedHex.q}, {selectedHex.r})
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['E', 'SE', 'SW', 'W', 'NW', 'NE'] as const).map((lbl, dir) => {
                      const existing = draft.harbors.find(
                        (hb) => hb.q === selectedHex.q && hb.r === selectedHex.r && hb.dir === dir,
                      );
                      return (
                        <button
                          key={dir}
                          type="button"
                          onClick={() => handleEdgeClick(selectedHex.q, selectedHex.r, dir)}
                          className={`py-1 px-1 rounded text-[10px] font-bold border cursor-pointer truncate ${
                            existing
                              ? 'bg-[#0F69A8] text-white border-[#094772]'
                              : 'bg-white text-[#352618] border-[#CDB27A] hover:bg-[#FEF3C7]'
                          }`}
                          title={existing ? `Current: ${existing.kind}` : `Place ${activeHarbor} harbor on ${lbl} edge`}
                        >
                          {lbl}: {existing ? (existing.kind === 'generic' ? '3:1' : existing.kind.slice(0, 2)) : '+'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Map Settings */}
          <section className="space-y-2 text-xs">
            <h3 className="font-serif font-bold text-sm text-[#5C3A16] border-b border-[#D2B679] pb-1">
              Map Settings
            </h3>
            <label className="block">
              <span className="font-semibold text-[#5C3A16]">Name</span>
              <input
                type="text"
                disabled={isReadOnly}
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-[#FFFDF5] border border-[#CDB27A] text-[#2B2014] disabled:opacity-75"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#5C3A16]">Description</span>
              <textarea
                rows={2}
                disabled={isReadOnly}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-[#FFFDF5] border border-[#CDB27A] text-[#2B2014] disabled:opacity-75"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="font-semibold text-[#5C3A16]">Category</span>
                <select
                  disabled={isReadOnly}
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value as CatanMapCategory })}
                  className="mt-1 w-full px-2 py-1.5 rounded-lg bg-[#FFFDF5] border border-[#CDB27A] text-[#2B2014] disabled:opacity-75"
                >
                  <option value="base">Base EarlyExplorers</option>
                  <option value="seafarers">Sea Expeditions</option>
                  <option value="custom">Custom</option>
                </select>
              </label>
              <label className="block">
                <span className="font-semibold text-[#5C3A16]">Target VP</span>
                <input
                  type="number"
                  min={6}
                  max={20}
                  disabled={isReadOnly}
                  value={draft.targetVp}
                  onChange={(e) => setDraft({ ...draft, targetVp: Number(e.target.value) || 10 })}
                  className="mt-1 w-full px-2 py-1.5 rounded-lg bg-[#FFFDF5] border border-[#CDB27A] text-[#2B2014] disabled:opacity-75"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="font-semibold text-[#5C3A16]">Island Bonus VP</span>
                <input
                  type="number"
                  min={0}
                  max={4}
                  disabled={isReadOnly}
                  value={draft.foreignIslandBonus ?? 0}
                  onChange={(e) => setDraft({ ...draft, foreignIslandBonus: Number(e.target.value) || 0 })}
                  className="mt-1 w-full px-2 py-1.5 rounded-lg bg-[#FFFDF5] border border-[#CDB27A] text-[#2B2014] disabled:opacity-75"
                />
              </label>
              <label className="flex items-center gap-2 pt-5 font-semibold text-[#5C3A16]">
                <input
                  type="checkbox"
                  disabled={isReadOnly}
                  checked={draft.allowRandomize ?? true}
                  onChange={(e) => setDraft({ ...draft, allowRandomize: e.target.checked })}
                />
                Shuffle OK
              </label>
            </div>
            <div className="flex items-center gap-4 pt-1">
              <label className="flex items-center gap-1.5 font-semibold text-[#5C3A16]">
                <input
                  type="checkbox"
                  disabled={isReadOnly}
                  checked={draft.hasShips}
                  onChange={(e) => setDraft({ ...draft, hasShips: e.target.checked })}
                />
                Ships Enabled
              </label>
              <label className="flex items-center gap-1.5 font-semibold text-[#5C3A16]">
                <input
                  type="checkbox"
                  disabled={isReadOnly}
                  checked={draft.hasPirate}
                  onChange={(e) => setDraft({ ...draft, hasPirate: e.target.checked })}
                />
                Pirate Ship
              </label>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
};

import React, { useMemo } from 'react';
import { PlantItem, ToxicityLevel } from '../types/plant';
import { Heart, Edit3, Trash2, Sprout, Ban, ShieldCheck, AlertCircle, ChevronRight, Check } from 'lucide-react';
import { isAnyModalActive } from '../utils/modalGuard';
import { useLongPress } from '../hooks/useLongPress';

interface Props {
  plants: PlantItem[];
  onSelect: (plant: PlantItem) => void;
  onEdit: (plant: PlantItem) => void;
  onDelete: (id: string) => void;
  onToggleFavorite: (plant: PlantItem) => void;
  compareIds?: string[];
  isCompareMode?: boolean;
  onToggleCompare?: (plant: PlantItem) => void;
  onLongPressCompare?: (plant: PlantItem) => void;
}

interface FamilyGroup {
  key: string;
  chineseName: string;
  latinName: string;
  items: PlantItem[];
}

function parseFamilyLabel(raw?: string): { chineseName: string; latinName: string } {
  const clean = (raw || '').trim();
  if (!clean) return { chineseName: '未分類', latinName: '' };

  const parenMatch = clean.match(/^(.+?)\s*\(([^)]+)\)$/);
  if (parenMatch) {
    return {
      chineseName: parenMatch[1].trim() || '未分類',
      latinName: parenMatch[2].trim(),
    };
  }

  const parts = clean.split(/\s+/);
  return {
    chineseName: parts[0] || '未分類',
    latinName: parts.slice(1).join(' '),
  };
}

interface RowProps {
  plant: PlantItem;
  isSelected: boolean;
  isCompareMode: boolean;
  onSelect: (plant: PlantItem) => void;
  onEdit: (plant: PlantItem) => void;
  onDelete: (id: string) => void;
  onToggleFavorite: (plant: PlantItem) => void;
  onToggleCompare?: (plant: PlantItem) => void;
  onLongPressCompare?: (plant: PlantItem) => void;
  renderToxicityStatus: (level: ToxicityLevel, isEdible?: boolean) => React.ReactNode;
}

const PlantListRow: React.FC<RowProps> = ({
  plant,
  isSelected,
  isCompareMode,
  onSelect,
  onEdit,
  onDelete,
  onToggleFavorite,
  onToggleCompare,
  onLongPressCompare,
  renderToxicityStatus,
}) => {
  const coverImgObj = plant.images.find((img) => img.isCover) || plant.images[0];
  const coverImage = coverImgObj?.dataUrl;
  const focusPos = coverImgObj?.focusPosition || 'center';

  const longPressHandlers = useLongPress({
    onLongPress: () => {
      if (onLongPressCompare) {
        onLongPressCompare(plant);
      } else {
        onToggleCompare?.(plant);
      }
    },
    onClick: (e) => {
      if (isAnyModalActive()) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (isCompareMode && onToggleCompare) {
        onToggleCompare(plant);
        return;
      }
      onSelect(plant);
    },
  });

  return (
    <div
      {...longPressHandlers}
      className={`group px-3 py-2 sm:px-3.5 sm:py-2.5 min-h-[48px] transition-colors cursor-pointer flex items-center justify-between gap-2.5 text-stone-200 select-none [content-visibility:auto] [contain-intrinsic-size:50px] ${
        isSelected
          ? 'bg-emerald-950/60 hover:bg-emerald-950/75'
          : 'hover:bg-stone-800/70 active:bg-stone-800'
      }`}
    >
      {/* Left: Selection Check (when in compare mode) + Compact Thumbnail + Name & Scientific Name */}
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {isCompareMode && (
          <div
            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
              isSelected
                ? 'bg-emerald-500 border-emerald-400 text-stone-950'
                : 'bg-stone-950 border-stone-600 text-transparent'
            }`}
            aria-hidden="true"
          >
            <Check className="w-3.5 h-3.5 stroke-[3]" />
          </div>
        )}

        <div
          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-stone-950 border overflow-hidden shrink-0 flex items-center justify-center transition-colors ${
            isSelected ? 'border-emerald-500/80' : 'border-stone-800'
          }`}
        >
          {coverImage ? (
            <img
              src={coverImage}
              alt={plant.name}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              style={{ objectPosition: focusPos }}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
            />
          ) : (
            <Sprout className="w-4 h-4 text-stone-600 group-hover:text-emerald-400 transition-colors" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5 min-w-0">
            <h3
              className={`font-semibold text-sm transition-colors truncate ${
                isSelected ? 'text-emerald-300' : 'text-stone-100 group-hover:text-emerald-300'
              }`}
            >
              {plant.name}
            </h3>
            {plant.aliases && plant.aliases.length > 0 && (
              <span className="text-[11px] text-stone-500 truncate hidden sm:inline">
                {plant.aliases[0]}
              </span>
            )}
          </div>
          {plant.scientificName && (
            <p className="text-[11px] text-stone-500 italic font-serif truncate leading-tight mt-0.5">
              {plant.scientificName}
            </p>
          )}
        </div>
      </div>

      {/* Right: Compact Status + Actions */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {renderToxicityStatus(plant.preparation.toxicity, plant.isEdible)}

        {!isCompareMode && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(plant);
              }}
              className="p-2 -my-1 rounded-lg hover:bg-stone-700/80 text-stone-500 hover:text-amber-400 transition cursor-pointer"
              title={plant.isFavorite ? '取消收藏' : '加入收藏'}
              aria-label={plant.isFavorite ? '取消收藏' : '加入收藏'}
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  plant.isFavorite ? 'fill-amber-400 text-amber-400' : 'text-stone-500'
                }`}
              />
            </button>

            <div className="hidden sm:flex items-center gap-0.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(plant);
                }}
                title="編輯"
                className="p-1.5 rounded-lg hover:bg-stone-700 text-stone-400 hover:text-emerald-300 transition cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.nativeEvent && typeof e.nativeEvent.stopImmediatePropagation === 'function') {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                  const plantName = plant.name || '此植物';
                  if (window.confirm(`確定要刪除「${plantName}」嗎？`)) {
                    onDelete(plant.id);
                  }
                }}
                title="刪除"
                className="p-1.5 rounded-lg hover:bg-stone-700 text-stone-400 hover:text-rose-400 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <ChevronRight className="w-3.5 h-3.5 text-stone-600 group-hover:text-emerald-400 transition-colors" />
          </>
        )}
      </div>
    </div>
  );
};

export const PlantListView: React.FC<Props> = ({
  plants,
  onSelect,
  onEdit,
  onDelete,
  onToggleFavorite,
  compareIds = [],
  isCompareMode = false,
  onToggleCompare,
  onLongPressCompare,
}) => {
  const familyGroups = useMemo<FamilyGroup[]>(() => {
    const map = new Map<string, FamilyGroup>();

    for (const plant of plants) {
      const { chineseName, latinName } = parseFamilyLabel(plant.family);
      const existing = map.get(chineseName);
      if (existing) {
        existing.items.push(plant);
        if (!existing.latinName && latinName) {
          existing.latinName = latinName;
        }
      } else {
        map.set(chineseName, {
          key: chineseName,
          chineseName,
          latinName,
          items: [plant],
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.chineseName === '未分類') return 1;
      if (b.chineseName === '未分類') return -1;
      return a.chineseName.localeCompare(b.chineseName, 'zh-Hant');
    });
  }, [plants]);

  const renderToxicityStatus = (level: ToxicityLevel, isEdible?: boolean) => {
    if (isEdible === false) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400 shrink-0 whitespace-nowrap">
          <Ban className="w-3 h-3" />
          <span>不可食</span>
        </span>
      );
    }
    switch (level) {
      case 'none':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 shrink-0 whitespace-nowrap">
            <ShieldCheck className="w-3 h-3" />
            <span>可食</span>
          </span>
        );
      case 'caution':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-400 shrink-0 whitespace-nowrap">
            <AlertCircle className="w-3 h-3" />
            <span>微毒</span>
          </span>
        );
      case 'toxic_raw':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400 shrink-0 whitespace-nowrap">
            <AlertCircle className="w-3 h-3" />
            <span>生食毒</span>
          </span>
        );
      case 'warning':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-purple-400 shrink-0 whitespace-nowrap">
            <AlertCircle className="w-3 h-3" />
            <span>部位毒</span>
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-2.5">
      {familyGroups.map((group) => (
        <section
          key={group.key}
          className="bg-stone-900/90 border border-stone-800/90 rounded-xl overflow-hidden"
        >
          {/* Compact Family Section Header */}
          <div className="px-3 py-1.5 bg-stone-950/75 border-b border-stone-800/80 flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2 min-w-0">
              <h2 className="text-xs font-semibold text-emerald-400 tracking-wide truncate">
                {group.chineseName}
              </h2>
              {group.latinName && (
                <span className="text-[11px] text-stone-500 font-serif italic truncate hidden sm:inline">
                  {group.latinName}
                </span>
              )}
            </div>
            <span className="text-[11px] text-stone-500 font-mono tabular-nums shrink-0">
              {group.items.length} 種
            </span>
          </div>

          {/* Compact Plant Rows */}
          <div className="divide-y divide-stone-800/70">
            {group.items.map((plant) => (
              <PlantListRow
                key={plant.id}
                plant={plant}
                isSelected={compareIds.includes(plant.id)}
                isCompareMode={isCompareMode}
                onSelect={onSelect}
                onEdit={onEdit}
                onDelete={onDelete}
                onToggleFavorite={onToggleFavorite}
                onToggleCompare={onToggleCompare}
                onLongPressCompare={onLongPressCompare}
                renderToxicityStatus={renderToxicityStatus}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};

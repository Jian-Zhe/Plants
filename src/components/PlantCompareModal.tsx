import React, { useEffect, useState } from 'react';
import { PlantItem } from '../types/plant';
import { notifyModalClosed, registerModalOpen } from '../utils/modalGuard';
import {
  X,
  Sprout,
  ShieldCheck,
  AlertCircle,
  Ban,
  Flame,
  Zap,
  Mountain,
  Eye,
  GitCompare,
  Sparkles,
} from 'lucide-react';

interface Props {
  plants: PlantItem[];
  isOpen: boolean;
  onClose: () => void;
  onRemovePlant: (id: string) => void;
  onClearAll: () => void;
  onSelectPlantDetail: (plant: PlantItem) => void;
}

const ELEVATION_MAP: Record<string, string> = {
  low: '低海拔 (<500m)',
  mid: '中海拔 (500-1,500m)',
  high: '高海拔 (>1,500m)',
  all: '全海拔通用',
};

const ABUNDANCE_MAP: Record<string, string> = {
  abundant: '極常見',
  common: '常見',
  occasional: '偶見',
  rare: '稀有',
};

export const PlantCompareModal: React.FC<Props> = ({
  plants,
  isOpen,
  onClose,
  onRemovePlant,
  onClearAll,
  onSelectPlantDetail,
}) => {
  const [activeSection, setActiveSection] = useState<'all' | 'features' | 'nutrition' | 'prep'>('all');

  useEffect(() => {
    if (!isOpen) return;
    const unregister = registerModalOpen();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        notifyModalClosed();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      unregister();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || plants.length === 0) return null;

  const ediblePlants = plants.filter((p) => p.isEdible !== false);
  const maxProtein = ediblePlants.length > 0 ? Math.max(...ediblePlants.map((p) => p.nutrition.protein || 0)) : 0;
  const maxFiber = ediblePlants.length > 0 ? Math.max(...ediblePlants.map((p) => p.nutrition.fiber || 0)) : 0;
  const maxCalories = ediblePlants.length > 0 ? Math.max(...ediblePlants.map((p) => p.nutrition.calories || 0)) : 0;

  const renderSafetyBadge = (plant: PlantItem) => {
    if (plant.isEdible === false) {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400">
          <Ban className="w-3.5 h-3.5 shrink-0" />
          <span>不可食用</span>
        </span>
      );
    }
    switch (plant.preparation.toxicity) {
      case 'none':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>安全可食</span>
          </span>
        );
      case 'caution':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>微毒 · 需川燙</span>
          </span>
        );
      case 'toxic_raw':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>生食有毒 · 需煮熟</span>
          </span>
        );
      case 'warning':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-purple-400">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>特定部位有毒</span>
          </span>
        );
    }
  };

  const colCount = plants.length;
  const minTableWidthClass =
    colCount <= 2 ? 'min-w-[540px]' : colCount === 3 ? 'min-w-[740px]' : 'min-w-[940px]';

  const showFeatures = activeSection === 'all' || activeSection === 'features';
  const showNutrition = activeSection === 'all' || activeSection === 'nutrition';
  const showPrep = activeSection === 'all' || activeSection === 'prep';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          notifyModalClosed();
          onClose();
        }
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 w-full max-w-6xl max-h-[92vh] flex flex-col rounded-2xl sm:rounded-3xl bg-stone-900 border border-stone-700/80 shadow-2xl text-stone-100 overflow-hidden"
      >
        {/* Top Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-stone-800 bg-stone-900/95 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-950 border border-emerald-700/60 flex items-center justify-center text-emerald-400">
              <GitCompare className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <span>植物並排比對</span>
                <span className="text-xs font-mono tabular-nums text-emerald-400">
                  {plants.length} 種
                </span>
              </h2>
              <p className="text-[11px] text-stone-400 hidden sm:block">
                左右對照辨識特徵、毒性與營養成分，快速區分相似物種
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Quick Focus Tabs */}
            <div className="hidden md:flex items-center gap-1 bg-stone-950 border border-stone-800 rounded-xl p-1 text-xs">
              {[
                { id: 'all', label: '全部項目' },
                { id: 'features', label: '特徵辨識' },
                { id: 'nutrition', label: '營養數值' },
                { id: 'prep', label: '處理與生態' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSection(tab.id as typeof activeSection)}
                  className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer whitespace-nowrap ${
                    activeSection === tab.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                onClearAll();
                notifyModalClosed();
                onClose();
              }}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-400 hover:text-rose-300 hover:bg-stone-800 transition cursor-pointer whitespace-nowrap"
            >
              清空結束
            </button>

            <button
              type="button"
              onClick={() => {
                notifyModalClosed();
                onClose();
              }}
              aria-label="關閉比對視窗"
              className="p-1.5 rounded-xl text-stone-400 hover:text-white hover:bg-stone-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mobile Focus Tabs */}
        <div className="md:hidden px-3 py-2 border-b border-stone-800/80 bg-stone-950/60 flex items-center gap-1 overflow-x-auto scrollbar-none text-xs shrink-0">
          {[
            { id: 'all', label: '全部' },
            { id: 'features', label: '特徵辨識' },
            { id: 'nutrition', label: '營養' },
            { id: 'prep', label: '處理與生態' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as typeof activeSection)}
              className={`px-3 py-1.5 rounded-lg font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                activeSection === tab.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-stone-900 text-stone-400 border border-stone-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Scrollable Comparison Table */}
        <div className="flex-1 overflow-auto">
          <table className={`w-full border-collapse text-left ${minTableWidthClass}`}>
            {/* Sticky Plant Headers */}
            <thead className="sticky top-0 z-20 bg-stone-900/95 backdrop-blur-md border-b border-stone-800">
              <tr>
                <th className="sticky left-0 z-30 w-24 sm:w-32 bg-stone-900/98 px-3 py-3 text-[11px] font-semibold text-stone-400 border-r border-stone-800 align-bottom">
                  對照項目
                </th>
                {plants.map((plant) => {
                  const coverObj = plant.images.find((img) => img.isCover) || plant.images[0];
                  const coverSrc = coverObj?.dataUrl;
                  const focusPos = coverObj?.focusPosition || 'center';

                  return (
                    <th
                      key={plant.id}
                      className="px-3 py-3 align-top border-r border-stone-800/60 last:border-r-0 min-w-[180px]"
                    >
                      <div className="flex items-start gap-2.5">
                        <div
                          onClick={() => {
                            notifyModalClosed();
                            onClose();
                            onSelectPlantDetail(plant);
                          }}
                          className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-stone-950 border border-stone-800 overflow-hidden shrink-0 flex items-center justify-center cursor-pointer hover:border-emerald-500/60 transition"
                        >
                          {coverSrc ? (
                            <img
                              src={coverSrc}
                              alt={plant.name}
                              referrerPolicy="no-referrer"
                              style={{ objectPosition: focusPos }}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Sprout className="w-5 h-5 text-stone-600" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                notifyModalClosed();
                                onClose();
                                onSelectPlantDetail(plant);
                              }}
                              className="text-left group cursor-pointer min-w-0"
                            >
                              <div className="font-bold text-sm text-white group-hover:text-emerald-300 transition truncate">
                                {plant.name}
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onRemovePlant(plant.id);
                                if (plants.length <= 1) {
                                  notifyModalClosed();
                                  onClose();
                                }
                              }}
                              title="移出比對"
                              aria-label={`移出 ${plant.name}`}
                              className="p-1 -mr-1 -mt-1 text-stone-500 hover:text-rose-400 rounded-lg hover:bg-stone-800 transition cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="text-[11px] text-stone-400 truncate mt-0.5">
                            {plant.family.split(' ')[0]}
                          </div>
                          {plant.scientificName && (
                            <div className="text-[10px] text-stone-500 italic font-serif truncate">
                              {plant.scientificName}
                            </div>
                          )}
                        </div>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-stone-800/70 text-xs">
              {/* Row: Edibility & Safety */}
              <tr className="bg-stone-900/40">
                <td className="sticky left-0 z-10 bg-stone-950/95 px-3 py-2.5 font-semibold text-stone-300 border-r border-stone-800 align-top">
                  食用安全
                </td>
                {plants.map((plant) => (
                  <td
                    key={plant.id}
                    className="px-3 py-2.5 border-r border-stone-800/60 last:border-r-0 align-top space-y-1"
                  >
                    {renderSafetyBadge(plant)}
                    {plant.preparation.toxicityNotes && (
                      <p className="text-[11px] text-stone-400 leading-relaxed">
                        {plant.preparation.toxicityNotes}
                      </p>
                    )}
                  </td>
                ))}
              </tr>

              {/* Row: Edible Parts */}
              <tr>
                <td className="sticky left-0 z-10 bg-stone-950/95 px-3 py-2.5 font-semibold text-stone-300 border-r border-stone-800 align-top">
                  可食部位
                </td>
                {plants.map((plant) => (
                  <td
                    key={plant.id}
                    className="px-3 py-2.5 border-r border-stone-800/60 last:border-r-0 align-top text-stone-200"
                  >
                    {plant.isEdible === false ? (
                      <span className="text-rose-400/90">無（不可食用）</span>
                    ) : plant.edibleParts?.length > 0 ? (
                      plant.edibleParts.join(' · ')
                    ) : (
                      <span className="text-stone-500">未填寫</span>
                    )}
                  </td>
                ))}
              </tr>

              {/* Features Section */}
              {showFeatures && (
                <>
                  <tr className="bg-stone-950/50">
                    <td
                      colSpan={plants.length + 1}
                      className="px-3 py-1.5 text-[11px] font-bold text-emerald-400 tracking-wide"
                    >
                      外觀與鑑別特徵
                    </td>
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-stone-950/95 px-3 py-2.5 font-semibold text-stone-300 border-r border-stone-800 align-top">
                      辨識關鍵
                    </td>
                    {plants.map((plant) => (
                      <td
                        key={plant.id}
                        className="px-3 py-2.5 border-r border-stone-800/60 last:border-r-0 align-top text-stone-200 leading-relaxed"
                      >
                        {plant.characteristics.distinctiveFeatures || (
                          <span className="text-stone-500">未填寫</span>
                        )}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-stone-950/95 px-3 py-2.5 font-semibold text-stone-300 border-r border-stone-800 align-top">
                      葉部形態
                    </td>
                    {plants.map((plant) => (
                      <td
                        key={plant.id}
                        className="px-3 py-2.5 border-r border-stone-800/60 last:border-r-0 align-top text-stone-300 leading-relaxed"
                      >
                        {plant.characteristics.leaves || <span className="text-stone-500">未填寫</span>}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-stone-950/95 px-3 py-2.5 font-semibold text-stone-300 border-r border-stone-800 align-top">
                      莖與根系
                    </td>
                    {plants.map((plant) => (
                      <td
                        key={plant.id}
                        className="px-3 py-2.5 border-r border-stone-800/60 last:border-r-0 align-top text-stone-300 leading-relaxed"
                      >
                        {plant.characteristics.stemAndRoots || (
                          <span className="text-stone-500">未填寫</span>
                        )}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-stone-950/95 px-3 py-2.5 font-semibold text-stone-300 border-r border-stone-800 align-top">
                      花與果實
                    </td>
                    {plants.map((plant) => {
                      const combined = [plant.characteristics.flowers, plant.characteristics.fruitsAndSeeds]
                        .filter(Boolean)
                        .join(' / ');
                      return (
                        <td
                          key={plant.id}
                          className="px-3 py-2.5 border-r border-stone-800/60 last:border-r-0 align-top text-stone-300 leading-relaxed"
                        >
                          {combined || <span className="text-stone-500">未填寫</span>}
                        </td>
                      );
                    })}
                  </tr>
                </>
              )}

              {/* Nutrition Section */}
              {showNutrition && (
                <>
                  <tr className="bg-stone-950/50">
                    <td
                      colSpan={plants.length + 1}
                      className="px-3 py-1.5 text-[11px] font-bold text-emerald-400 tracking-wide"
                    >
                      營養成分對照（每 100g）
                    </td>
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-stone-950/95 px-3 py-2.5 font-semibold text-stone-300 border-r border-stone-800 align-top">
                      <span className="inline-flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5 text-orange-400" />
                        熱量
                      </span>
                    </td>
                    {plants.map((plant) => {
                      const val = plant.isEdible === false ? 0 : plant.nutrition.calories;
                      const isBest = ediblePlants.length > 1 && val > 0 && val === maxCalories;
                      return (
                        <td
                          key={plant.id}
                          className="px-3 py-2.5 border-r border-stone-800/60 last:border-r-0 align-top font-mono tabular-nums"
                        >
                          {plant.isEdible === false ? (
                            <span className="text-stone-500">—</span>
                          ) : (
                            <span className={isBest ? 'text-orange-300 font-bold' : 'text-stone-200'}>
                              {val} kcal {isBest ? '· 最高' : ''}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-stone-950/95 px-3 py-2.5 font-semibold text-stone-300 border-r border-stone-800 align-top">
                      <span className="inline-flex items-center gap-1">
                        <Zap className="w-3.5 h-3.5 text-blue-400" />
                        蛋白質
                      </span>
                    </td>
                    {plants.map((plant) => {
                      const val = plant.isEdible === false ? 0 : plant.nutrition.protein;
                      const isBest = ediblePlants.length > 1 && val > 0 && val === maxProtein;
                      return (
                        <td
                          key={plant.id}
                          className="px-3 py-2.5 border-r border-stone-800/60 last:border-r-0 align-top font-mono tabular-nums"
                        >
                          {plant.isEdible === false ? (
                            <span className="text-stone-500">—</span>
                          ) : (
                            <span className={isBest ? 'text-blue-300 font-bold' : 'text-stone-200'}>
                              {val} g {isBest ? '· 最高' : ''}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-stone-950/95 px-3 py-2.5 font-semibold text-stone-300 border-r border-stone-800 align-top">
                      膳食纖維
                    </td>
                    {plants.map((plant) => {
                      const val = plant.isEdible === false ? 0 : plant.nutrition.fiber;
                      const isBest = ediblePlants.length > 1 && val > 0 && val === maxFiber;
                      return (
                        <td
                          key={plant.id}
                          className="px-3 py-2.5 border-r border-stone-800/60 last:border-r-0 align-top font-mono tabular-nums"
                        >
                          {plant.isEdible === false ? (
                            <span className="text-stone-500">—</span>
                          ) : (
                            <span className={isBest ? 'text-emerald-300 font-bold' : 'text-stone-200'}>
                              {val} g {isBest ? '· 最高' : ''}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-stone-950/95 px-3 py-2.5 font-semibold text-stone-300 border-r border-stone-800 align-top">
                      碳水 / 脂肪
                    </td>
                    {plants.map((plant) => (
                      <td
                        key={plant.id}
                        className="px-3 py-2.5 border-r border-stone-800/60 last:border-r-0 align-top font-mono tabular-nums text-stone-300"
                      >
                        {plant.isEdible === false ? (
                          <span className="text-stone-500">—</span>
                        ) : (
                          `${plant.nutrition.carbohydrates}g / ${plant.nutrition.fat}g`
                        )}
                      </td>
                    ))}
                  </tr>
                </>
              )}

              {/* Preparation & Ecology Section */}
              {showPrep && (
                <>
                  <tr className="bg-stone-950/50">
                    <td
                      colSpan={plants.length + 1}
                      className="px-3 py-1.5 text-[11px] font-bold text-emerald-400 tracking-wide"
                    >
                      處理方式與生態分佈
                    </td>
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-stone-950/95 px-3 py-2.5 font-semibold text-stone-300 border-r border-stone-800 align-top">
                      抗營養/毒素
                    </td>
                    {plants.map((plant) => (
                      <td
                        key={plant.id}
                        className="px-3 py-2.5 border-r border-stone-800/60 last:border-r-0 align-top text-stone-300 leading-relaxed"
                      >
                        {plant.preparation.antinutrients || (
                          <span className="text-stone-500">無明顯記載</span>
                        )}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-stone-950/95 px-3 py-2.5 font-semibold text-stone-300 border-r border-stone-800 align-top">
                      處理與烹調
                    </td>
                    {plants.map((plant) => (
                      <td
                        key={plant.id}
                        className="px-3 py-2.5 border-r border-stone-800/60 last:border-r-0 align-top text-stone-300 leading-relaxed space-y-1"
                      >
                        {plant.preparation.cookingMethods?.length > 0 && (
                          <div className="text-emerald-300 font-medium">
                            {plant.preparation.cookingMethods.join(' · ')}
                          </div>
                        )}
                        <p>{plant.preparation.prepMethod || '未填寫'}</p>
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-stone-950/95 px-3 py-2.5 font-semibold text-stone-300 border-r border-stone-800 align-top">
                      <span className="inline-flex items-center gap-1">
                        <Mountain className="w-3.5 h-3.5 text-emerald-400" />
                        棲地海拔
                      </span>
                    </td>
                    {plants.map((plant) => (
                      <td
                        key={plant.id}
                        className="px-3 py-2.5 border-r border-stone-800/60 last:border-r-0 align-top text-stone-300 leading-relaxed space-y-1"
                      >
                        <div className="text-stone-200 font-medium">
                          {ELEVATION_MAP[plant.distribution.elevation] || plant.distribution.elevation} ·{' '}
                          {ABUNDANCE_MAP[plant.distribution.abundance] || plant.distribution.abundance}
                        </div>
                        <div>{plant.distribution.habitat?.join('、') || '未填寫'}</div>
                        <div className="text-[11px] text-stone-400">
                          採集季：{plant.distribution.season?.join('、') || '未填寫'}
                        </div>
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-stone-950/95 px-3 py-2.5 font-semibold text-stone-300 border-r border-stone-800 align-top">
                      詳細資料
                    </td>
                    {plants.map((plant) => (
                      <td
                        key={plant.id}
                        className="px-3 py-2.5 border-r border-stone-800/60 last:border-r-0 align-top"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            notifyModalClosed();
                            onClose();
                            onSelectPlantDetail(plant);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-emerald-700 text-stone-200 hover:text-white text-xs font-medium transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>查看完整圖鑑</span>
                        </button>
                      </td>
                    ))}
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

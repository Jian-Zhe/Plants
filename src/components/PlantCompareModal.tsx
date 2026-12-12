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
  Images,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  LayoutGrid,
  Columns2,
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
  const [activeSection, setActiveSection] = useState<'all' | 'photos' | 'features' | 'nutrition' | 'prep'>('all');
  const [photoLayout, setPhotoLayout] = useState<'carousel' | 'gallery'>('carousel');
  const [activePhotoIndexMap, setActivePhotoIndexMap] = useState<Record<string, number>>({});
  const [lightboxState, setLightboxState] = useState<{ plantId: string; index: number } | null>(null);

  // Initialize active photo index to each plant's cover image when plants change
  useEffect(() => {
    setActivePhotoIndexMap((prev) => {
      const next: Record<string, number> = { ...prev };
      plants.forEach((p) => {
        const imgs = p.images || [];
        if (next[p.id] === undefined || next[p.id] >= imgs.length) {
          const coverIdx = imgs.findIndex((img) => img.isCover);
          next[p.id] = coverIdx >= 0 ? coverIdx : 0;
        }
      });
      return next;
    });
  }, [plants]);

  useEffect(() => {
    if (!isOpen) return;
    const unregister = registerModalOpen();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxState) {
          setLightboxState(null);
          return;
        }
        notifyModalClosed();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      unregister();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, lightboxState]);

  if (!isOpen || plants.length === 0) return null;

  const ediblePlants = plants.filter((p) => p.isEdible !== false);
  const maxProtein = ediblePlants.length > 0 ? Math.max(...ediblePlants.map((p) => p.nutrition.protein || 0)) : 0;
  const maxFiber = ediblePlants.length > 0 ? Math.max(...ediblePlants.map((p) => p.nutrition.fiber || 0)) : 0;
  const maxCalories = ediblePlants.length > 0 ? Math.max(...ediblePlants.map((p) => p.nutrition.calories || 0)) : 0;

  const setPlantPhotoIndex = (plantId: string, idx: number, total: number) => {
    if (total <= 0) return;
    const wrapped = ((idx % total) + total) % total;
    setActivePhotoIndexMap((prev) => ({ ...prev, [plantId]: wrapped }));
  };

  const stepAllPhotos = (delta: number) => {
    setActivePhotoIndexMap((prev) => {
      const next: Record<string, number> = { ...prev };
      plants.forEach((p) => {
        const total = p.images?.length || 0;
        if (total > 1) {
          const cur = prev[p.id] ?? 0;
          next[p.id] = (((cur + delta) % total) + total) % total;
        }
      });
      return next;
    });
  };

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

  const photoGridColsClass =
    colCount === 2
      ? 'grid-cols-2'
      : colCount === 3
      ? 'grid-cols-2 md:grid-cols-3'
      : 'grid-cols-2 lg:grid-cols-4';

  const showPhotos = activeSection === 'all' || activeSection === 'photos';
  const showTable = activeSection !== 'photos';
  const showFeatures = activeSection === 'all' || activeSection === 'features';
  const showNutrition = activeSection === 'all' || activeSection === 'nutrition';
  const showPrep = activeSection === 'all' || activeSection === 'prep';

  const maxPhotoCount = Math.max(0, ...plants.map((p) => p.images?.length || 0));

  const lightboxPlant = lightboxState ? plants.find((p) => p.id === lightboxState.plantId) : null;
  const lightboxImages = lightboxPlant?.images || [];
  const lightboxImg = lightboxState ? lightboxImages[lightboxState.index] : null;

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
                左右對照每一張照片、辨識特徵、毒性與營養成分，快速區分相似物種
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Quick Focus Tabs */}
            <div className="hidden md:flex items-center gap-1 bg-stone-950 border border-stone-800 rounded-xl p-1 text-xs">
              {[
                { id: 'all', label: '全部項目' },
                { id: 'photos', label: '照片對照' },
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
            { id: 'photos', label: '照片對照' },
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

        {/* Main Scrollable Content */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden">
          {/* Dedicated Side-by-Side Photo Comparison Panel */}
          {showPhotos && (
            <section className="p-3 sm:p-4 border-b border-stone-800 bg-stone-950/40 space-y-3">
              {/* Photo Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                  <Images className="w-4 h-4" />
                  <span>實拍照片對照</span>
                  <span className="text-[11px] text-stone-400 font-normal hidden sm:inline">
                    點擊縮圖可各自切換部位對比，點擊大圖可放大
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {photoLayout === 'carousel' && maxPhotoCount > 1 && (
                    <div className="flex items-center bg-stone-900 border border-stone-800 rounded-lg p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => stepAllPhotos(-1)}
                        className="px-2 py-1 rounded hover:bg-stone-800 text-stone-300 hover:text-white transition cursor-pointer flex items-center gap-0.5 whitespace-nowrap"
                        title="所有植物同時看上一張"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>同步上張</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => stepAllPhotos(1)}
                        className="px-2 py-1 rounded hover:bg-stone-800 text-stone-300 hover:text-white transition cursor-pointer flex items-center gap-0.5 whitespace-nowrap"
                        title="所有植物同時看下一張"
                      >
                        <span>同步下張</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Switch between Carousel and Expand All */}
                  <div className="flex items-center bg-stone-900 border border-stone-800 rounded-lg p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPhotoLayout('carousel')}
                      className={`px-2 py-1 rounded font-medium flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                        photoLayout === 'carousel'
                          ? 'bg-emerald-600 text-white'
                          : 'text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      <Columns2 className="w-3 h-3" />
                      <span>並排切換</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoLayout('gallery')}
                      className={`px-2 py-1 rounded font-medium flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                        photoLayout === 'gallery'
                          ? 'bg-emerald-600 text-white'
                          : 'text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      <LayoutGrid className="w-3 h-3" />
                      <span>全部展開</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Side-by-Side Plant Photo Columns */}
              <div className={`grid ${photoGridColsClass} gap-2.5 sm:gap-3.5`}>
                {plants.map((plant) => {
                  const imgs = plant.images || [];
                  const activeIdx = Math.min(activePhotoIndexMap[plant.id] ?? 0, Math.max(0, imgs.length - 1));
                  const currentImg = imgs[activeIdx];

                  return (
                    <div
                      key={plant.id}
                      className="rounded-xl bg-stone-900 border border-stone-800 overflow-hidden flex flex-col"
                    >
                      {/* Compact Plant Label Header */}
                      <div className="px-2.5 py-2 border-b border-stone-800/80 flex items-center justify-between gap-1.5 bg-stone-900/90">
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-white truncate">
                            {plant.name}
                          </div>
                          <div className="text-[10px] text-stone-400 truncate">
                            {plant.family.split(' ')[0]} · 共 {imgs.length} 張
                          </div>
                        </div>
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
                          className="p-1 text-stone-500 hover:text-rose-400 rounded hover:bg-stone-800 transition cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {imgs.length === 0 ? (
                        <div className="aspect-[4/3] w-full flex flex-col items-center justify-center bg-stone-950 text-stone-600 p-3 text-center">
                          <Sprout className="w-8 h-8 mb-1.5 text-stone-700" />
                          <span className="text-[11px] text-stone-500">尚無照片</span>
                        </div>
                      ) : photoLayout === 'carousel' ? (
                        <div className="flex flex-col">
                          {/* Active Photo Frame */}
                          <div className="relative aspect-[4/3] w-full bg-stone-950 overflow-hidden group">
                            <img
                              src={currentImg.dataUrl}
                              alt={currentImg.caption || `${plant.name} 照片 ${activeIdx + 1}`}
                              referrerPolicy="no-referrer"
                              style={{ objectPosition: currentImg.focusPosition || 'center' }}
                              onClick={() => setLightboxState({ plantId: plant.id, index: activeIdx })}
                              className="w-full h-full object-cover cursor-zoom-in transition-transform duration-300 group-hover:scale-[1.03]"
                            />

                            {/* Top-left Photo Counter & Cover indicator */}
                            <div className="absolute top-1.5 left-1.5 flex items-center gap-1 pointer-events-none">
                              <span className="px-1.5 py-0.5 rounded bg-black/70 text-stone-100 text-[10px] font-mono tabular-nums backdrop-blur-sm">
                                {activeIdx + 1}/{imgs.length}
                              </span>
                              {currentImg.isCover && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-600/90 text-white text-[10px] font-semibold">
                                  主圖
                                </span>
                              )}
                            </div>

                            {/* Top-right Zoom button */}
                            <button
                              type="button"
                              onClick={() => setLightboxState({ plantId: plant.id, index: activeIdx })}
                              title="放大檢視照片"
                              aria-label="放大檢視照片"
                              className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-black/65 hover:bg-black/85 text-stone-200 hover:text-white backdrop-blur-sm transition cursor-pointer"
                            >
                              <Maximize2 className="w-3.5 h-3.5" />
                            </button>

                            {/* Prev / Next Arrows if multiple photos */}
                            {imgs.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPlantPhotoIndex(plant.id, activeIdx - 1, imgs.length);
                                  }}
                                  aria-label="上一張照片"
                                  className="absolute left-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center backdrop-blur-sm transition cursor-pointer"
                                >
                                  <ChevronLeft className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPlantPhotoIndex(plant.id, activeIdx + 1, imgs.length);
                                  }}
                                  aria-label="下一張照片"
                                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center backdrop-blur-sm transition cursor-pointer"
                                >
                                  <ChevronRight className="w-4 h-4" />
                                </button>
                              </>
                            )}

                            {/* Caption overlay */}
                            {currentImg.caption && (
                              <div className="absolute bottom-0 inset-x-0 px-2 py-1 bg-gradient-to-t from-black/90 via-black/60 to-transparent text-[10px] text-stone-200 truncate pointer-events-none">
                                {currentImg.caption}
                              </div>
                            )}
                          </div>

                          {/* All-Photos Thumbnail Strip for Quick Picking */}
                          {imgs.length > 1 && (
                            <div className="p-1.5 bg-stone-950/80 border-t border-stone-800/80 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                              {imgs.map((img, idx) => (
                                <button
                                  key={img.id || idx}
                                  type="button"
                                  onClick={() => setPlantPhotoIndex(plant.id, idx, imgs.length)}
                                  className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-md overflow-hidden border shrink-0 transition cursor-pointer ${
                                    idx === activeIdx
                                      ? 'border-emerald-400 ring-1 ring-emerald-400/60 opacity-100'
                                      : 'border-stone-800 opacity-60 hover:opacity-100'
                                  }`}
                                  title={img.caption || `照片 ${idx + 1}`}
                                >
                                  <img
                                    src={img.dataUrl}
                                    alt={img.caption || `${plant.name} 縮圖 ${idx + 1}`}
                                    referrerPolicy="no-referrer"
                                    style={{ objectPosition: img.focusPosition || 'center' }}
                                    className="w-full h-full object-cover"
                                  />
                                  <span className="absolute bottom-0 right-0 px-1 text-[9px] font-mono bg-black/75 text-stone-200 rounded-tl">
                                    {idx + 1}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        /* Gallery Expand-All Mode: show EVERY photo stacked in column */
                        <div className="p-2 space-y-2 bg-stone-950/60">
                          {imgs.map((img, idx) => (
                            <div
                              key={img.id || idx}
                              onClick={() => setLightboxState({ plantId: plant.id, index: idx })}
                              className="relative aspect-[4/3] w-full rounded-lg overflow-hidden bg-stone-950 border border-stone-800 hover:border-emerald-500/70 cursor-zoom-in group"
                            >
                              <img
                                src={img.dataUrl}
                                alt={img.caption || `${plant.name} 照片 ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                style={{ objectPosition: img.focusPosition || 'center' }}
                                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                              />
                              <div className="absolute top-1.5 left-1.5 flex items-center gap-1 pointer-events-none">
                                <span className="px-1.5 py-0.5 rounded bg-black/70 text-stone-100 text-[10px] font-mono tabular-nums">
                                  #{idx + 1}
                                </span>
                                {img.isCover && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-600/90 text-white text-[10px] font-semibold">
                                    主圖
                                  </span>
                                )}
                              </div>
                              {img.caption && (
                                <div className="absolute bottom-0 inset-x-0 px-2 py-1 bg-gradient-to-t from-black/90 via-black/60 to-transparent text-[10px] text-stone-200 truncate">
                                  {img.caption}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Scrollable Comparison Table */}
          {showTable && (
            <div className="overflow-x-auto">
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
          )}
        </div>
      </div>

      {/* Photo Zoom Lightbox Overlay */}
      {lightboxState && lightboxPlant && lightboxImg && (
        <div
          className="fixed inset-0 z-[60] bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-3 sm:p-6"
          onClick={(e) => {
            e.stopPropagation();
            setLightboxState(null);
          }}
        >
          {/* Top Bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl flex items-center justify-between gap-3 pb-3 text-stone-200"
          >
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold text-white truncate">
                {lightboxPlant.name}
              </div>
              <div className="text-xs text-stone-400 truncate">
                第 {lightboxState.index + 1} / {lightboxImages.length} 張
                {lightboxImg.caption ? ` · ${lightboxImg.caption}` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLightboxState(null)}
              aria-label="關閉放大檢視"
              className="p-2 rounded-xl bg-stone-900/90 border border-stone-700 text-stone-300 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Main Zoomed Image */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-4xl flex-1 min-h-0 flex items-center justify-center"
          >
            <img
              src={lightboxImg.dataUrl}
              alt={lightboxImg.caption || lightboxPlant.name}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[75vh] object-contain rounded-xl shadow-2xl"
            />

            {lightboxImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = (lightboxState.index - 1 + lightboxImages.length) % lightboxImages.length;
                    setLightboxState({ plantId: lightboxPlant.id, index: nextIdx });
                    setPlantPhotoIndex(lightboxPlant.id, nextIdx, lightboxImages.length);
                  }}
                  aria-label="上一張"
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-stone-900/85 hover:bg-stone-800 border border-stone-700 text-white flex items-center justify-center cursor-pointer shadow-lg"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = (lightboxState.index + 1) % lightboxImages.length;
                    setLightboxState({ plantId: lightboxPlant.id, index: nextIdx });
                    setPlantPhotoIndex(lightboxPlant.id, nextIdx, lightboxImages.length);
                  }}
                  aria-label="下一張"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-stone-900/85 hover:bg-stone-800 border border-stone-700 text-white flex items-center justify-center cursor-pointer shadow-lg"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          {/* Bottom Thumbnails */}
          {lightboxImages.length > 1 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="mt-3 flex items-center gap-2 overflow-x-auto max-w-full py-1"
            >
              {lightboxImages.map((img, idx) => (
                <button
                  key={img.id || idx}
                  type="button"
                  onClick={() => {
                    setLightboxState({ plantId: lightboxPlant.id, index: idx });
                    setPlantPhotoIndex(lightboxPlant.id, idx, lightboxImages.length);
                  }}
                  className={`w-12 h-12 rounded-lg overflow-hidden border shrink-0 transition cursor-pointer ${
                    idx === lightboxState.index
                      ? 'border-emerald-400 ring-2 ring-emerald-400/50 opacity-100'
                      : 'border-stone-700 opacity-55 hover:opacity-100'
                  }`}
                >
                  <img
                    src={img.dataUrl}
                    alt={img.caption || `縮圖 ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

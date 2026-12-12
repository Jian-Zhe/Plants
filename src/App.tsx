import React, { useState, useEffect, useMemo, useRef } from 'react';
import { User } from 'firebase/auth';
import { PlantItem, PlantFilterOptions } from './types/plant';
import {
  getAllPlants,
  savePlant,
  deletePlant,
  subscribeToCloudPlants,
  syncLocalPlantsToCloud,
  hasPendingOfflineSync,
} from './utils/db';
import { loginWithGoogle, logoutUser, subscribeToAuth, handleAuthRedirect, refreshCurrentAuth, auth } from './firebase';
import { Navbar } from './components/Navbar';
import { FilterBar } from './components/FilterBar';
import { PlantCard } from './components/PlantCard';
import { PlantListView } from './components/PlantListView';
import { PlantDetailModal } from './components/PlantDetailModal';
import { PlantFormModal } from './components/PlantFormModal';
import { PlantCompareModal } from './components/PlantCompareModal';
import { BackupModal } from './components/BackupModal';
import { LearningModal } from './components/LearningModal';
import { AISettingsModal } from './components/AISettingsModal';
import { LoginModal } from './components/LoginModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { loadUserSettingsFromCloud } from './utils/userSettings';
import {
  Sprout,
  Plus,
  RotateCcw,
  GitCompare,
  X,
} from 'lucide-react';

export default function App() {
  const [plants, setPlants] = useState<PlantItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  // Active Modals State
  const [selectedPlant, setSelectedPlant] = useState<PlantItem | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPlant, setEditingPlant] = useState<PlantItem | null>(null);
  const [isBackupOpen, setIsBackupOpen] = useState(false);
  const [isLearningOpen, setIsLearningOpen] = useState(false);
  const [isAiSettingsOpen, setIsAiSettingsOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isOnlyFavorites, setIsOnlyFavorites] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      return 'list';
    }
    return 'grid';
  });
  const [visibleCount, setVisibleCount] = useState(40);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [isCompareMode, setIsCompareMode] = useState(false);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  // Filter State
  const [filters, setFilters] = useState<PlantFilterOptions>({
    searchQuery: '',
    family: 'all',
    category: 'all',
    calorieRange: [0, 150],
    minProtein: 0,
    minFiber: 0,
    habitat: 'all',
    elevation: 'all',
    season: 'all',
    sortBy: 'updatedAt',
    edibility: 'all',
  });

  // Listen to Firebase Auth state & manage instant cache-first boot + cloud sync
  useEffect(() => {
    let isMounted = true;
    let hasLocalCache = false;
    let lastResumeCheck = 0;

    // 1. Instant Cache-First Boot: render local IndexedDB plants immediately (< 50ms) without waiting for network
    getAllPlants()
      .then((cached) => {
        if (!isMounted) return;
        if (cached.length > 0) {
          hasLocalCache = true;
          setPlants(cached);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        console.warn('Initial local cache read error:', err);
      });

    // Check if returning from a mobile redirect sign-in flow
    handleAuthRedirect()
      .then((redirectUser) => {
        if (!isMounted) return;
        if (redirectUser) {
          setCurrentUser(redirectUser);
          setIsLoginModalOpen(false);
          showToast(`歡迎回來，${redirectUser.displayName || redirectUser.email || '植物家'}！已連線雲端`);
        }
        setIsAuthLoading(false);
      })
      .catch((err) => {
        console.warn('Redirect check error:', err);
        if (isMounted) setIsAuthLoading(false);
      });

    // Standalone PWA & Mobile resume detection (throttled to avoid unnecessary reloads on every tab switch)
    const handleAppResume = async () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (auth.currentUser && now - lastResumeCheck < 60000) {
          return;
        }
        lastResumeCheck = now;
        try {
          const user = await refreshCurrentAuth();
          if (isMounted && user) {
            setCurrentUser(user);
            setIsLoginModalOpen(false);
          }
        } catch (err) {
          console.warn('Error refreshing auth on app resume:', err);
        }
      }
    };

    document.addEventListener('visibilitychange', handleAppResume);
    window.addEventListener('focus', handleAppResume);

    let unsubscribeFirestore: (() => void) | null = null;

    const unsubscribeAuth = subscribeToAuth(async (user) => {
      if (!isMounted) return;
      setCurrentUser(user);
      setIsAuthLoading(false);
      if (user) {
        setIsLoginModalOpen(false);
        // Sync Gemini API Key and Model choice from Firebase Cloud (non-blocking)
        void loadUserSettingsFromCloud(user.uid);
      }

      if (unsubscribeFirestore) {
        unsubscribeFirestore();
        unsubscribeFirestore = null;
      }

      if (user) {
        setIsSyncing(true);
        try {
          // Only perform full local-to-cloud upload if offline changes exist (avoids duplicate full collection fetch on every boot)
          if (hasPendingOfflineSync()) {
            const localList = await getAllPlants();
            await syncLocalPlantsToCloud(user.uid, localList);
          }

          // Subscribe directly to Firestore (backed by persistentLocalCache for instant offline-first hits & delta updates)
          unsubscribeFirestore = subscribeToCloudPlants(user.uid, (cloudPlants) => {
            if (!isMounted) return;
            setPlants(cloudPlants);
            setIsSyncing(false);
            setIsLoading(false);
          });
        } catch (err) {
          console.error('Error during cloud sync setup:', err);
          if (isMounted) {
            setIsSyncing(false);
            setIsLoading(false);
          }
        }
      } else {
        // Offline / Guest Mode: load from IndexedDB if not already loaded
        if (!hasLocalCache) {
          try {
            const list = await getAllPlants();
            if (isMounted) setPlants(list);
          } catch (err) {
            console.error('Error loading plants', err);
          } finally {
            if (isMounted) setIsLoading(false);
          }
        } else {
          setIsLoading(false);
        }
      }
    });

    return () => {
      isMounted = false;
      document.removeEventListener('visibilitychange', handleAppResume);
      window.removeEventListener('focus', handleAppResume);
      unsubscribeAuth();
      if (unsubscribeFirestore) {
        unsubscribeFirestore();
      }
    };
  }, []);

  // Authentication Handlers
  const handleLogin = () => {
    setIsLoginModalOpen(true);
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
      setCurrentUser(null);
      showToast('已安全登出 Google 帳號，切換為本機離線模式');
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  // Save Plant Handler (Local + Cloud if signed in)
  const handleSavePlant = async (saved: PlantItem) => {
    // 1. Optimistic update so the plant appears instantly in the list and detail modal
    setPlants((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      if (exists) {
        return prev.map((p) => (p.id === saved.id ? saved : p));
      }
      return [saved, ...prev];
    });
    setSelectedPlant((prev) => (prev && prev.id === saved.id ? saved : prev));

    // 2. Persist to local storage and Cloud Firestore
    try {
      await savePlant(saved, currentUser?.uid);
    } catch (err) {
      console.error('Error saving plant to database:', err);
    }
  };

  // Delete Plant Handler (Local + Cloud if signed in)
  const handleDeletePlant = async (id: string) => {
    await deletePlant(id, currentUser?.uid);
    setPlants((prev) => prev.filter((p) => p.id !== id));
    if (selectedPlant?.id === id) {
      setSelectedPlant(null);
    }
  };

  // Toggle Favorite
  const handleToggleFavorite = async (plant: PlantItem) => {
    const updated: PlantItem = {
      ...plant,
      isFavorite: !plant.isFavorite,
      updatedAt: new Date().toISOString(),
    };
    await savePlant(updated, currentUser?.uid);
    setPlants((prev) => prev.map((p) => (p.id === plant.id ? updated : p)));
    if (selectedPlant?.id === plant.id) {
      setSelectedPlant(updated);
    }
  };

  // Compare Selection Handlers
  const MAX_COMPARE_PLANTS = 4;

  const handleToggleCompare = (plant: PlantItem) => {
    setCompareIds((prev) => {
      if (prev.includes(plant.id)) {
        const next = prev.filter((id) => id !== plant.id);
        return next;
      }
      if (prev.length >= MAX_COMPARE_PLANTS) {
        showToast(`最多同時比對 ${MAX_COMPARE_PLANTS} 種植物，請先移出其中一筆`);
        return prev;
      }
      if (!isCompareMode) {
        setIsCompareMode(true);
      }
      return [...prev, plant.id];
    });
  };

  const handleLongPressCompare = (plant: PlantItem) => {
    setIsCompareMode(true);
    setCompareIds((prev) => {
      if (prev.includes(plant.id)) {
        return prev.filter((id) => id !== plant.id);
      }
      if (prev.length >= MAX_COMPARE_PLANTS) {
        showToast(`最多同時比對 ${MAX_COMPARE_PLANTS} 種植物`);
        return prev;
      }
      const next = [...prev, plant.id];
      if (next.length === 1) {
        showToast(`已加入「${plant.name}」，請點選其他植物開始比對`);
      }
      return next;
    });
  };

  const handleClearCompare = () => {
    setCompareIds([]);
    setIsCompareMode(false);
    setIsCompareModalOpen(false);
  };

  const handleToggleCompareMode = () => {
    if (isCompareMode) {
      handleClearCompare();
    } else {
      setIsCompareMode(true);
      showToast('已開啟比對選取模式：點選想比較的植物');
    }
  };

  const comparePlants = useMemo(() => {
    const map = new Map(plants.map((p) => [p.id, p]));
    return compareIds.map((id) => map.get(id)).filter((p): p is PlantItem => Boolean(p));
  }, [plants, compareIds]);

  // Filter and Sort Pipeline
  const filteredPlants = useMemo(() => {
    return plants
      .filter((plant) => {
        // Favorites filter
        if (isOnlyFavorites && !plant.isFavorite) return false;

        // Search query
        if (filters.searchQuery) {
          const q = filters.searchQuery.toLowerCase().trim();
          const matchName = plant.name.toLowerCase().includes(q);
          const matchSci = plant.scientificName.toLowerCase().includes(q);
          const matchAlias = plant.aliases?.some((a) => a.toLowerCase().includes(q));
          const matchFamily = plant.family.toLowerCase().includes(q);
          const matchFeatures =
            plant.characteristics.distinctiveFeatures.toLowerCase().includes(q) ||
            plant.characteristics.leaves.toLowerCase().includes(q);
          const matchPrep = plant.preparation.prepMethod.toLowerCase().includes(q);
          const matchCook = plant.preparation.cookingMethods?.some((m) => m.toLowerCase().includes(q));

          if (!matchName && !matchSci && !matchAlias && !matchFamily && !matchFeatures && !matchPrep && !matchCook) {
            return false;
          }
        }

        // Edibility filter
        if (filters.edibility && filters.edibility !== 'all') {
          const isPlantEdible = plant.isEdible !== false;
          if (filters.edibility === 'edible' && !isPlantEdible) return false;
          if (filters.edibility === 'inedible' && isPlantEdible) return false;
        }

        // Family filter
        if (filters.family !== 'all') {
          if (!plant.family.startsWith(filters.family)) return false;
        }

        // Nutrition filters: only apply to edible plants so inedible plants (0 kcal/protein) are not filtered out
        if (plant.isEdible !== false) {
          // Nutrition: Calories
          if (
            plant.nutrition.calories < filters.calorieRange[0] ||
            plant.nutrition.calories > filters.calorieRange[1]
          ) {
            return false;
          }

          // Nutrition: Protein
          if (plant.nutrition.protein < filters.minProtein) {
            return false;
          }

          // Nutrition: Fiber
          if (plant.nutrition.fiber < filters.minFiber) {
            return false;
          }
        }

        // Habitat
        if (filters.habitat !== 'all') {
          if (!plant.distribution.habitat.some((h) => h.includes(filters.habitat))) {
            return false;
          }
        }

        // Elevation
        if (filters.elevation !== 'all') {
          if (plant.distribution.elevation !== filters.elevation && plant.distribution.elevation !== 'all') {
            return false;
          }
        }

        // Season
        if (filters.season !== 'all') {
          if (
            !plant.distribution.season.includes(filters.season) &&
            !plant.distribution.season.includes('全年')
          ) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        switch (filters.sortBy) {
          case 'protein_desc':
            return b.nutrition.protein - a.nutrition.protein;
          case 'calories_asc':
            return a.nutrition.calories - b.nutrition.calories;
          case 'calories_desc':
            return b.nutrition.calories - a.nutrition.calories;
          case 'fiber_desc':
            return b.nutrition.fiber - a.nutrition.fiber;
          case 'name':
            return a.name.localeCompare(b.name, 'zh-Hant');
          case 'updatedAt':
          default:
            return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime();
        }
      });
  }, [plants, filters, isOnlyFavorites]);

  // In list mode, keep plants contiguously ordered by botanical family while preserving sort order within each family
  const orderedPlants = useMemo(() => {
    if (viewMode !== 'list') return filteredPlants;

    const getFamilyKey = (family?: string) => {
      const clean = (family || '').trim().split(/\s+/)[0];
      return clean || '未分類';
    };

    return [...filteredPlants].sort((a, b) => {
      const famA = getFamilyKey(a.family);
      const famB = getFamilyKey(b.family);
      if (famA !== famB) {
        if (famA === '未分類') return 1;
        if (famB === '未分類') return -1;
        return famA.localeCompare(famB, 'zh-Hant');
      }
      return 0;
    });
  }, [filteredPlants, viewMode]);

  const batchSize = viewMode === 'list' ? 80 : 24;

  // Reset progressive render window when filters or view mode change
  useEffect(() => {
    setVisibleCount(viewMode === 'list' ? 80 : 24);
  }, [filters, isOnlyFavorites, viewMode]);

  const visiblePlants = useMemo(
    () => orderedPlants.slice(0, visibleCount),
    [orderedPlants, visibleCount]
  );

  // Automatically load next batch as user scrolls near bottom
  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || visibleCount >= orderedPlants.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(orderedPlants.length, prev + batchSize));
        }
      },
      { rootMargin: '400px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [visibleCount, orderedPlants.length, batchSize]);

  // Favorites count for Navbar badge
  const favoritesCount = useMemo(() => plants.filter((p) => p.isFavorite).length, [plants]);

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 flex flex-col font-sans selection:bg-emerald-600 selection:text-white pb-24 sm:pb-12">
      {/* Top Navbar */}
      <Navbar
        onOpenLearningMode={() => setIsLearningOpen(true)}
        onOpenBackup={() => setIsBackupOpen(true)}
        onOpenAiSettings={() => setIsAiSettingsOpen(true)}
        isOnlyFavorites={isOnlyFavorites}
        onToggleOnlyFavorites={() => setIsOnlyFavorites(!isOnlyFavorites)}
        favoritesCount={favoritesCount}
        user={currentUser}
        isAuthLoading={isAuthLoading}
        isSyncing={isSyncing}
        onLogin={handleLogin}
        onLogout={handleLogout}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6 flex-1 w-full space-y-5">


        {/* Multi-dimensional Filter Bar */}
        <FilterBar
          plants={plants}
          filters={filters}
          onChange={setFilters}
          filteredCount={filteredPlants.length}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          isCompareMode={isCompareMode}
          compareCount={compareIds.length}
          onToggleCompareMode={handleToggleCompareMode}
        />

        {/* Main Content Area */}
        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center text-stone-500">
            <Sprout className="w-10 h-10 animate-bounce text-emerald-500 mb-3" />
            <p className="text-sm">載入植物圖鑑資料庫中...</p>
          </div>
        ) : plants.length === 0 ? (
          /* Zero Plants in Library (Clean State) */
          <div className="py-20 px-4 rounded-3xl bg-stone-900/40 border border-stone-800/80 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-950/60 border border-emerald-700/40 flex items-center justify-center mx-auto text-emerald-400 shadow-lg">
              <Sprout className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-white">目前尚無植物紀錄</h3>
              <p className="text-xs text-stone-400 max-w-md mx-auto leading-relaxed">
                您可以立即新增您在野外採集或園藝栽培認識的植物，並可使用 AI 智能辨識與快速填寫！
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
              <button
                onClick={() => {
                  setEditingPlant(null);
                  setIsFormOpen(true);
                }}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm text-white font-semibold shadow-lg shadow-emerald-950/40 transition active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>新增第一株植物</span>
              </button>
            </div>
          </div>
        ) : filteredPlants.length === 0 ? (
          /* Filtered empty state */
          <div className="py-20 px-4 rounded-3xl bg-stone-900/40 border border-stone-800/80 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-stone-800 flex items-center justify-center mx-auto text-stone-500">
              <Sprout className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-white">找不到符合篩選條件的植物紀錄</h3>
              <p className="text-xs text-stone-400 max-w-md mx-auto">
                可以嘗試放寬熱量或蛋白質範圍、切換科別，或點選下方按鈕重設所有篩選。
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() =>
                  setFilters({
                    searchQuery: '',
                    family: 'all',
                    category: 'all',
                    calorieRange: [0, 150],
                    minProtein: 0,
                    minFiber: 0,
                    habitat: 'all',
                    elevation: 'all',
                    season: 'all',
                    sortBy: 'updatedAt',
                    edibility: 'all',
                  })
                }
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-xs text-stone-200 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>重設所有篩選條件</span>
              </button>

              <button
                onClick={() => {
                  setEditingPlant(null);
                  setIsFormOpen(true);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs text-white font-semibold transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>新增這株植物</span>
              </button>
            </div>
          </div>
        ) : viewMode === 'list' ? (
          /* List Mode (Clean & Fast Name Browsing) */
          <>
            <PlantListView
              plants={visiblePlants}
              onSelect={setSelectedPlant}
              onEdit={(p) => {
                setEditingPlant(p);
                setIsFormOpen(true);
              }}
              onDelete={handleDeletePlant}
              onToggleFavorite={handleToggleFavorite}
              compareIds={compareIds}
              isCompareMode={isCompareMode}
              onToggleCompare={handleToggleCompare}
              onLongPressCompare={handleLongPressCompare}
            />
            {visibleCount < orderedPlants.length && (
              <div ref={loadMoreRef} className="pt-3 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => Math.min(orderedPlants.length, prev + batchSize))}
                  className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-800 text-xs text-stone-300 transition cursor-pointer"
                >
                  載入更多植物（還有 {orderedPlants.length - visibleCount} 筆）
                </button>
              </div>
            )}
          </>
        ) : (
          /* Standard Grid View */
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
              {visiblePlants.map((plant) => (
                <PlantCard
                  key={plant.id}
                  plant={plant}
                  onSelect={setSelectedPlant}
                  onEdit={(p) => {
                    setEditingPlant(p);
                    setIsFormOpen(true);
                  }}
                  onDelete={handleDeletePlant}
                  onToggleFavorite={handleToggleFavorite}
                  isSelectedForCompare={compareIds.includes(plant.id)}
                  isCompareMode={isCompareMode}
                  onToggleCompare={handleToggleCompare}
                  onLongPressCompare={handleLongPressCompare}
                />
              ))}
            </div>
            {visibleCount < orderedPlants.length && (
              <div ref={loadMoreRef} className="pt-3 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => Math.min(orderedPlants.length, prev + batchSize))}
                  className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-800 text-xs text-stone-300 transition cursor-pointer"
                >
                  載入更多植物（還有 {orderedPlants.length - visibleCount} 筆）
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Floating Compare Basket Bar */}
      {isCompareMode && (
        <div className="fixed bottom-4 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-2xl z-40 rounded-2xl bg-stone-900/95 border border-emerald-500/60 shadow-2xl shadow-black/80 backdrop-blur-md px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto scrollbar-none">
            {comparePlants.length === 0 ? (
              <span className="text-xs text-stone-400 px-1 truncate">
                點選植物加入比對（最多 4 種）
              </span>
            ) : (
              comparePlants.map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-950/90 border border-emerald-700/60 text-xs text-emerald-200 shrink-0"
                >
                  <span className="max-w-[84px] truncate font-medium">{p.name}</span>
                  <button
                    type="button"
                    onClick={() => handleToggleCompare(p)}
                    aria-label={`移出 ${p.name}`}
                    className="text-emerald-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleClearCompare}
              className="px-2.5 py-2 rounded-xl text-xs font-medium text-stone-400 hover:text-white hover:bg-stone-800 transition cursor-pointer whitespace-nowrap"
            >
              取消
            </button>
            <button
              type="button"
              disabled={comparePlants.length < 2}
              onClick={() => setIsCompareModalOpen(true)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap ${
                comparePlants.length >= 2
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm cursor-pointer'
                  : 'bg-stone-800 text-stone-500 cursor-not-allowed'
              }`}
            >
              <GitCompare className="w-3.5 h-3.5" />
              <span>
                {comparePlants.length < 2 ? `再選 ${2 - comparePlants.length} 種` : `比對 (${comparePlants.length})`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Floating Action Button for Adding Plant (Desktop & Mobile) */}
      <div className={`fixed right-6 z-30 transition-all ${isCompareMode ? 'bottom-20 sm:bottom-6' : 'bottom-6'}`}>
        <button
          onClick={() => {
            setEditingPlant(null);
            setIsFormOpen(true);
          }}
          className="w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shadow-2xl shadow-emerald-950/90 active:scale-95 hover:scale-105 transition-all border border-emerald-400/50 group cursor-pointer"
          title="新增植物紀錄"
        >
          <Plus className="w-7 h-7 group-hover:rotate-90 transition-transform duration-200" />
        </button>
      </div>

      {/* Offline Status Toast Indicator */}
      <OfflineIndicator />

      {/* Modals */}
      <PlantDetailModal
        plant={selectedPlant}
        isOpen={!!selectedPlant}
        onClose={() => setSelectedPlant(null)}
        onEdit={(p) => {
          setEditingPlant(p);
          setIsFormOpen(true);
        }}
        onDelete={handleDeletePlant}
        onToggleFavorite={handleToggleFavorite}
        onSave={handleSavePlant}
        isCompared={selectedPlant ? compareIds.includes(selectedPlant.id) : false}
        onToggleCompare={handleToggleCompare}
      />

      <PlantCompareModal
        plants={comparePlants}
        isOpen={isCompareModalOpen}
        onClose={() => setIsCompareModalOpen(false)}
        onRemovePlant={(id) => {
          setCompareIds((prev) => {
            const next = prev.filter((item) => item !== id);
            if (next.length === 0) setIsCompareMode(false);
            return next;
          });
        }}
        onClearAll={handleClearCompare}
        onSelectPlantDetail={(plant) => setSelectedPlant(plant)}
      />

      <PlantFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingPlant(null);
        }}
        onSave={handleSavePlant}
        editingPlant={editingPlant}
        onOpenAiSettings={() => setIsAiSettingsOpen(true)}
      />

      <BackupModal
        isOpen={isBackupOpen}
        onClose={() => setIsBackupOpen(false)}
        onDataChanged={(updated) => setPlants(updated)}
        totalPlants={plants.length}
        userUid={currentUser?.uid}
      />

      <LearningModal
        isOpen={isLearningOpen}
        onClose={() => setIsLearningOpen(false)}
        plants={plants}
      />

      <AISettingsModal
        isOpen={isAiSettingsOpen}
        onClose={() => setIsAiSettingsOpen(false)}
        userUid={currentUser?.uid}
      />

      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        onSuccess={(loggedUser) => {
          if (loggedUser) {
            setCurrentUser(loggedUser);
            showToast(`登入成功！已連線 Google 雲端同步 (${loggedUser.displayName || loggedUser.email})`);
          }
          setIsLoginModalOpen(false);
        }}
      />

      {/* Floating Notification Toast */}
      {toastMessage && (
        <div className="fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-emerald-950/95 text-emerald-100 border border-emerald-500/80 shadow-2xl flex items-center gap-2 text-xs font-semibold backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-200">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

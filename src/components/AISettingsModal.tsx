import React, { useState } from 'react';
import { X, Sparkles, Key, Check, Cpu, Zap, ShieldCheck, Info } from 'lucide-react';
import { getStoredApiKey, setStoredApiKey, getStoredModel, setStoredModel, AVAILABLE_MODELS, fetchAvailableGeminiModels, ModelOption } from '../utils/gemini';
import { syncUserSettingsToCloud } from '../utils/userSettings';
import { notifyModalClosed, registerModalOpen } from '../utils/modalGuard';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  userUid?: string | null;
}

export const AISettingsModal: React.FC<Props> = ({ isOpen, onClose, userUid }) => {
  const [keyInput, setKeyInput] = useState(() => getStoredApiKey());
  const [modelInput, setModelInput] = useState(() => getStoredModel());
  const [modelsList, setModelsList] = useState<ModelOption[]>(AVAILABLE_MODELS);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Sync inputs with stored state and fetch available models dynamically from Google API
  React.useEffect(() => {
    if (isOpen) {
      const currentKey = getStoredApiKey();
      setKeyInput(currentKey);
      setModelInput(getStoredModel());

      setIsFetchingModels(true);
      fetchAvailableGeminiModels(currentKey)
        .then((list) => {
          setModelsList(list);
        })
        .catch(() => {
          setModelsList(AVAILABLE_MODELS);
        })
        .finally(() => {
          setIsFetchingModels(false);
        });
    }
  }, [isOpen]);

  // Close on Escape key press
  React.useEffect(() => {
    if (!isOpen) return;
    const unregisterModal = registerModalOpen();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      unregisterModal();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSelectModel = (id: string) => {
    setModelInput(id);
    setStoredModel(id); // Auto-save immediately to localStorage
    if (userUid) {
      syncUserSettingsToCloud(userUid, keyInput, id);
    }
  };

  const handleSave = () => {
    setStoredApiKey(keyInput);
    setStoredModel(modelInput);
    if (userUid) {
      syncUserSettingsToCloud(userUid, keyInput, modelInput);
    }
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 1000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto bg-black/85 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          notifyModalClosed();
          onClose();
        }
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 w-full max-w-lg rounded-2xl sm:rounded-3xl bg-stone-900 border border-stone-700 shadow-2xl text-stone-100 flex flex-col max-h-[calc(100dvh-2rem)] sm:max-h-[90vh] overflow-hidden my-auto"
      >
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-stone-800 bg-stone-900/95 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-950/70 border border-amber-600/40 flex items-center justify-center text-amber-400 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">AI 智能填寫與模型設定</h2>
              <p className="text-xs text-stone-400">自訂 Gemini 模型與 API Key，避免額度過快耗盡</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-xs sm:text-sm text-stone-300">
          {/* Sub-tier and High-availability Model Explanation Box */}
          <div className="p-3.5 bg-emerald-950/40 border border-emerald-600/50 rounded-2xl space-y-2">
            <div className="flex items-center gap-2 text-emerald-300 font-semibold text-xs sm:text-sm">
              <Zap className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>已移除高階耗能模型 · 升級多重次級備援</span>
            </div>
            <p className="text-stone-300 text-xs leading-relaxed">
              為徹底避免免費額度迅速被吃光，系統已全面<strong>移除最耗配額的旗艦模型</strong>，改為提供多款輕量級（Flash-Lite / Flash）次級模型選項。
            </p>
            <p className="text-emerald-300 text-xs leading-relaxed font-medium">
              💡 <strong>高可用備援機制</strong>：您可以自由選擇任一輕量模型；若所選模型恰逢 Google 伺服器繁忙或短暫無回應，系統會自動在下方其他輕量模型間<strong>無縫備援輪詢</strong>，兼顧省額度與高穩定性！
            </p>
          </div>

          {/* Model Selection */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-stone-200 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                <span>選擇使用的 Gemini 模型（自動同步最新支援型號）</span>
              </label>
              {isFetchingModels ? (
                <span className="text-[10px] text-amber-400 animate-pulse flex items-center gap-1">
                  <Sparkles className="w-3 h-3 animate-spin" />
                  正在自動更新模型列表...
                </span>
              ) : (
                <span className="text-[10px] text-emerald-400 flex items-center gap-1">
                  ✓ 已自動同步 Google 支援模型
                </span>
              )}
            </div>

            <div className="space-y-2">
              {modelsList.map((m) => {
                const isSelected = modelInput === m.id;
                return (
                  <label
                    key={m.id}
                    onClick={() => handleSelectModel(m.id)}
                    className={`block p-3 rounded-xl border transition cursor-pointer text-left ${
                      isSelected
                        ? 'bg-emerald-950/80 border-emerald-500 text-emerald-100 ring-1 ring-emerald-500 shadow-md'
                        : 'bg-stone-950/60 border-stone-800 text-stone-400 hover:border-stone-700 hover:text-stone-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="gemini_model"
                          checked={isSelected}
                          onChange={() => handleSelectModel(m.id)}
                          className="text-emerald-500 focus:ring-emerald-500 h-3.5 w-3.5 cursor-pointer"
                        />
                        <span className="font-bold text-xs sm:text-sm text-white">{m.name}</span>
                        {isSelected && (
                          <span className="text-[10px] text-emerald-400 bg-emerald-950/90 border border-emerald-600/60 px-1.5 py-0.2 rounded font-medium">
                            ✓ 即時生效中
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${
                          m.isRecommended
                            ? 'bg-emerald-900 border-emerald-500 text-emerald-300'
                            : 'bg-stone-800 border-stone-700 text-stone-400'
                        }`}
                      >
                        {m.tag}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-400 mt-1 pl-5.5 leading-relaxed font-mono">
                      ID: {m.id} - {m.desc}
                    </p>
                  </label>
                );
              })}
            </div>
          </div>

          {/* API Key Input */}
          <div className="pt-2 border-t border-stone-800">
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-stone-200 flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5 text-amber-400" />
                <span>Gemini API Key</span>
              </label>
              {userUid ? (
                <span className="text-[10px] text-emerald-400 bg-emerald-950/80 border border-emerald-700/60 px-2 py-0.5 rounded-full font-medium">
                  ☁️ 已連結 Firebase 帳號跨裝置同步
                </span>
              ) : (
                <span className="text-[10px] text-stone-400 bg-stone-800 border border-stone-700 px-2 py-0.5 rounded-full">
                  本機儲存 (登入後可同步至雲端)
                </span>
              )}
            </div>
            <input
              type="password"
              placeholder="AIzaSy..."
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-stone-950 border border-stone-700 text-stone-100 placeholder-stone-600 focus:outline-none focus:border-emerald-500 font-mono text-xs"
            />
            <p className="text-[11px] text-stone-500 mt-1 leading-relaxed">
              可在 Google AI Studio 免費取得 API Key 填入。{userUid ? '已儲存至您的 Firebase 帳號，切換手機或電腦均可直接使用！' : '登入 Google 帳號後將自動備份至雲端，多裝置免重複輸入。'}
            </p>
          </div>

          {savedSuccess && (
            <div className="p-3 bg-emerald-950/80 border border-emerald-600 rounded-xl flex items-center gap-2 text-emerald-300 text-xs animate-in fade-in duration-150">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>設定已成功儲存{userUid ? '並同步至雲端帳號' : ''}！下次 AI 查詢將優先使用您選取的模型與 Key。</span>
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-stone-800 bg-stone-950/70 flex justify-end gap-2.5">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-xs font-medium text-stone-300 transition"
          >
            取消
          </button>
          <button
            onClick={handleSave}
            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white shadow-md transition cursor-pointer"
          >
            儲存模型與設定
          </button>
        </div>
      </div>
    </div>
  );
};

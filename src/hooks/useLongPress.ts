import { useRef, useCallback } from 'react';
import type React from 'react';

interface UseLongPressOptions {
  onLongPress: () => void;
  onClick?: (e: React.MouseEvent) => void;
  delay?: number;
  moveThreshold?: number;
}

export function useLongPress({
  onLongPress,
  onClick,
  delay = 420,
  moveThreshold = 10,
}: UseLongPressOptions) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const pointerActiveRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pointerActiveRef.current = false;
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      // Only primary mouse button or touch/pen
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      // Do not start long press if user pressed an inner action button or link
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, a, input, select, textarea')) {
        return;
      }

      longPressTriggeredRef.current = false;
      pointerActiveRef.current = true;
      startPosRef.current = { x: e.clientX, y: e.clientY };

      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }

      timerRef.current = setTimeout(() => {
        if (!pointerActiveRef.current) return;
        longPressTriggeredRef.current = true;
        pointerActiveRef.current = false;
        timerRef.current = null;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(18);
          } catch {
            // Ignore vibration permission errors
          }
        }
        onLongPress();
      }, delay);
    },
    [delay, onLongPress]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!pointerActiveRef.current || !startPosRef.current) return;
      const dx = Math.abs(e.clientX - startPosRef.current.x);
      const dy = Math.abs(e.clientY - startPosRef.current.y);
      if (dx > moveThreshold || dy > moveThreshold) {
        clearTimer();
      }
    },
    [clearTimer, moveThreshold]
  );

  const onPointerUp = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  const onPointerCancel = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  const onContextMenu = useCallback((e: React.MouseEvent) => {
    // Prevent native long-press context menu when long-press selection just fired or is active
    if (longPressTriggeredRef.current || pointerActiveRef.current) {
      e.preventDefault();
    }
  }, []);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (longPressTriggeredRef.current) {
        longPressTriggeredRef.current = false;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      onClick?.(e);
    },
    [onClick]
  );

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onPointerLeave: onPointerCancel,
    onContextMenu,
    onClick: handleClick,
  };
}

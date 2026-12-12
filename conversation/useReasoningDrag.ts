import { useEffect, useRef, useState, type PointerEvent } from 'react';

const HOLD_MS = 750;
const THUMB_RADIUS = 14;
const BUTTON_GAP = 8;
const INFINITY_SPACE = THUMB_RADIUS * 2 + BUTTON_GAP;

interface Preview {
  index: number;
  position: number;
  holding: boolean;
}

function pointerPosition(event: PointerEvent, supportsPersistent: boolean) {
  const bounds = event.currentTarget.getBoundingClientRect();
  const width = bounds.width - THUMB_RADIUS * 2;
  const track = Math.max(1, width - (supportsPersistent ? INFINITY_SPACE : 0));
  const offset = Math.max(0, Math.min(event.clientX - bounds.left - THUMB_RADIUS, width));
  return { position: Math.min(offset / track, 1), overButton: offset >= track + INFINITY_SPACE / 2 };
}

/** Preview the drag locally. Only a released stop or completed hold changes conversation settings. */
export function useReasoningDrag(levels: string[], effort: string, select: (value: string) => void) {
  const [preview, setPreview] = useState<Preview>();
  const gesture = useRef<{ id: number; timer?: number; startOnButton: boolean } | undefined>(undefined);
  const supportsPersistent = levels.at(-1) === 'persistent';
  const lastNormal = Math.max(0, levels.length - (supportsPersistent ? 2 : 1));
  const cancel = () => {
    window.clearTimeout(gesture.current?.timer);
    gesture.current = undefined;
    setPreview(undefined);
  };
  useEffect(() => () => window.clearTimeout(gesture.current?.timer), []);

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId) return;
    const { position, overButton } = pointerPosition(event, supportsPersistent);
    if (drag.startOnButton && overButton) return;
    if (drag.startOnButton) {
      drag.startOnButton = false;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const holding = overButton && effort !== 'persistent';
    const index = overButton ? levels.length - 1 : Math.round(position * lastNormal);
    setPreview({ index, position, holding });
    if (!holding) {
      window.clearTimeout(drag.timer);
      drag.timer = undefined;
    } else if (drag.timer === undefined) {
      drag.timer = window.setTimeout(() => {
        cancel();
        select('persistent');
      }, HOLD_MS);
    }
  };
  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0 || levels.length < 2) return;
    const button = (event.target as Element).closest('button');
    if (button && effort !== 'persistent') return;
    gesture.current = { id: event.pointerId, startOnButton: !!button };
    if (button) return button.setPointerCapture(event.pointerId);
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.querySelector('input')?.focus({ preventScroll: true });
    move(event);
  };
  const end = (event: PointerEvent<HTMLDivElement>) => {
    const drag = gesture.current;
    if (drag?.id !== event.pointerId) return;
    cancel();
    if (!preview || drag.startOnButton) return;
    select(levels[preview.holding ? lastNormal : preview.index]);
  };
  const index = Math.max(0, levels.indexOf(effort));
  return {
    supportsPersistent, lastNormal, index, preview,
    position: preview?.position ?? Math.min(index / Math.max(1, lastNormal), 1),
    handlers: {
      onPointerDown: start, onPointerMove: move, onPointerUp: end, onPointerCancel: cancel,
      onLostPointerCapture: (event: PointerEvent<HTMLDivElement>) => {
        if (event.target === event.currentTarget) cancel();
      },
      onKeyDown: cancel,
    },
  };
}

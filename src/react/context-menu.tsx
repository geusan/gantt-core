"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { GanttContextMenuItem, GanttContextMenuTarget } from "./types.js";

type Props = {
  menu: { target: GanttContextMenuTarget; items: readonly GanttContextMenuItem[]; x: number; y: number };
  menuRef: RefObject<HTMLDivElement | null>;
  themeRef: RefObject<HTMLElement | null>;
  label: string;
  className: string;
  close: (restoreFocus?: boolean) => void;
  select: (id: string) => void;
};

export function ContextMenu({ menu, menuRef, themeRef, label, className, close, select }: Props) {
  const focusedId = useRef<string | null>(null);
  const previousTarget = useRef("");
  const targetKey = JSON.stringify([menu.target.row.id, menu.target.task?.id, menu.target.date, menu.x, menu.y]);
  const itemKey = JSON.stringify(menu.items.map(({ id, label, disabled }) => [id, label, Boolean(disabled)]));
  useLayoutEffect(() => {
    const element = menuRef.current;
    if (!element) return;
    if (themeRef.current) {
      const computed = getComputedStyle(themeRef.current);
      for (const property of Array.from(computed)) {
        if (property.startsWith("--gc-")) element.style.setProperty(property, computed.getPropertyValue(property));
      }
      element.style.fontFamily = computed.fontFamily;
    }
    const rect = element.getBoundingClientRect();
    element.style.left = `${Math.max(6, Math.min(menu.x, window.innerWidth - rect.width - 6))}px`;
    element.style.top = `${Math.max(6, Math.min(menu.y, window.innerHeight - rect.height - 6))}px`;
    if (previousTarget.current !== targetKey) focusedId.current = null;
    previousTarget.current = targetKey;
    const buttons = Array.from(element.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
    const focus = buttons.find((button) => button.dataset.gcMenuItem === focusedId.current) ?? buttons[0];
    focus?.focus({ preventScroll: true });
  }, [menu.x, menu.y, targetKey, itemKey, menuRef, themeRef]);

  return createPortal(
    <div className={`gc-gantt gc-context-menu ${className}`} ref={menuRef} role="menu" aria-label={label} style={{ left: menu.x, top: menu.y }} onKeyDown={(event) => {
      const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
      const index = buttons.findIndex((button) => button === document.activeElement);
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(true); }
      else if (event.key === "Tab") close(true);
      else {
        const next = event.key === "ArrowDown" ? (index + 1) % buttons.length
          : event.key === "ArrowUp" ? (index - 1 + buttons.length) % buttons.length
            : event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : undefined;
        if (next !== undefined) { event.preventDefault(); buttons[next]?.focus(); }
      }
    }}>
      {menu.items.map((item) => <button key={item.id} data-gc-menu-item={item.id} onFocus={() => { focusedId.current = item.id; }} type="button" role="menuitem" tabIndex={-1} disabled={item.disabled} onClick={() => select(item.id)}>{item.label}</button>)}
    </div>, document.body,
  );
}

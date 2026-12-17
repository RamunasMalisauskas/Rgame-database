import { useLayoutEffect, type RefObject } from "react";

export function alignBoxColumns(root: HTMLElement): void {
  const stacked = document.documentElement.dataset.view !== "list";
  for (const grid of root.querySelectorAll<HTMLElement>(".grid")) {
    const items = [...grid.children].filter(
      (node): node is HTMLElement => node instanceof HTMLElement,
    );
    for (const item of items) item.style.transform = "";
    if (!stacked || items.length < 2) continue;

    const rects = items.map((item) => item.getBoundingClientRect());
    const groups = new Map<number, number[]>();
    rects.forEach((rect, index) => {
      const left = Math.round(rect.left);
      const indexes = groups.get(left) ?? [];
      indexes.push(index);
      groups.set(left, indexes);
    });
    if (groups.size < 2) continue;

    let maxBottom = Number.NEGATIVE_INFINITY;
    const columns: { indexes: number[]; bottom: number }[] = [];
    for (const indexes of groups.values()) {
      const bottom = indexes.reduce((lowest, index) => {
        const edge = rects[index]?.bottom ?? lowest;
        return edge > lowest ? edge : lowest;
      }, Number.NEGATIVE_INFINITY);
      if (bottom > maxBottom) maxBottom = bottom;
      columns.push({ indexes, bottom });
    }

    for (const column of columns) {
      const shift = Math.round(maxBottom - column.bottom);
      if (shift <= 1) continue;
      for (const index of column.indexes) {
        const item = items[index];
        if (item) item.style.transform = `translateY(${shift}px)`;
      }
    }
  }
}

type AlignInputs = {
  status: string;
  groups: unknown;
  games: unknown;
  columns: unknown;
  roles: unknown;
  sorts: unknown;
  order?: unknown;
};

export function useAlignBoxColumns(
  rootRef: RefObject<HTMLElement | null>,
  inputs: AlignInputs,
): void {
  const { status, groups, games, columns, roles, sorts, order } = inputs;

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let alive = true;
    alignBoxColumns(root);
    let width = root.clientWidth;
    let frame = 0;
    const run = () => {
      if (!alive) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (alive) alignBoxColumns(root);
      });
    };
    const resize = new ResizeObserver(() => {
      if (root.clientWidth === width) return;
      width = root.clientWidth;
      run();
    });
    resize.observe(root);
    const view = new MutationObserver(run);
    view.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-view"],
    });
    if ("fonts" in document) void document.fonts.ready.then(run);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      resize.disconnect();
      view.disconnect();
      for (const item of root.querySelectorAll<HTMLElement>(".grid > li")) {
        item.style.transform = "";
      }
    };
  }, [rootRef, status, groups, games, columns, roles, sorts, order]);
}

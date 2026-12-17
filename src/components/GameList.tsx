import { useLayoutEffect, useRef, useState } from "react";
import { GameCard } from "./GameCard.tsx";
import { gameKey } from "../lib/gameFunctions.ts";
import {
  boxFor,
  groupHasTags,
  nextSectionSort,
  sectionId,
  sortLocationGames,
  type ColumnRoles,
  type LocationGroup,
  type SectionSort,
  type SortKey,
} from "../lib/games.ts";
import type { Game } from "../types.ts";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "name", label: "name" },
  { key: "rating", label: "rating" },
  { key: "tags", label: "tags" },
];

function sortMark(sort: SectionSort | null, key: SortKey): string {
  if (!sort || sort.key !== key) return "↑↓";
  return sort.dir === "asc" ? "↑" : "↓";
}

type GameListProps = {
  status: "loading" | "ready" | "error";
  hasGames: boolean;
  groups: LocationGroup[];
  games: Game[];
  columns: string[];
  roles: ColumnRoles;
  onOpen: (game: Game, index: number) => void;
  onEdit: (game: Game, index: number) => void;
};

function SortPills({
  title,
  sort,
  showTags,
  onSort,
}: {
  title: string;
  sort: SectionSort | null;
  showTags: boolean;
  onSort: (key: SortKey) => void;
}) {
  return (
    <div className="section-sort" role="group" aria-label={`Sort ${title}`}>
      {SORTS.map((item) => {
        if (item.key === "tags" && !showTags) return null;
        const pressed = sort?.key === item.key;
        const dir = pressed ? (sort.dir === "asc" ? "ascending" : "descending") : "";
        return (
          <button
            key={item.key}
            type="button"
            className="sort-pill"
            aria-pressed={pressed}
            aria-label={
              pressed ? `Sort ${title} by ${item.label}, ${dir}` : `Sort ${title} by ${item.label}`
            }
            onClick={() => onSort(item.key)}
          >
            {item.label}
            <span aria-hidden="true">{sortMark(sort, item.key)}</span>
          </button>
        );
      })}
    </div>
  );
}

function alignColumns(root: HTMLElement) {
  const stacked = document.documentElement.dataset.view !== "list";
  const grids = root.querySelectorAll<HTMLUListElement>(".grid");
  for (const grid of grids) {
    const items = [...grid.children] as HTMLElement[];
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
    let maxBottom = 0;
    const columns = [...groups.values()].map((indexes) => {
      const bottom = Math.max(...indexes.map((index) => rects[index].bottom));
      if (bottom > maxBottom) maxBottom = bottom;
      return { indexes, bottom };
    });
    for (const column of columns) {
      const shift = Math.round(maxBottom - column.bottom);
      if (shift <= 1) continue;
      for (const index of column.indexes) {
        items[index].style.transform = `translateY(${shift}px)`;
      }
    }
  }
}

export function GameList({
  status,
  hasGames,
  groups,
  games,
  columns,
  roles,
  onOpen,
  onEdit,
}: GameListProps) {
  const [sorts, setSorts] = useState<Record<string, SectionSort | null>>({});
  const sectionsRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = sectionsRef.current;
    if (!root) return;
    let alive = true;
    alignColumns(root);
    let width = root.clientWidth;
    let frame = 0;
    const run = () => {
      if (!alive) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (alive) alignColumns(root);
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
    void document.fonts?.ready.then(run);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      resize.disconnect();
      view.disconnect();
      for (const item of root.querySelectorAll<HTMLElement>(".grid > li")) {
        item.style.transform = "";
      }
    };
  }, [groups, sorts, games, columns, roles, status]);

  if (status === "loading") {
    return (
      <ul className="grid" aria-hidden="true">
        <li className="card skeleton" />
        <li className="card skeleton" />
        <li className="card skeleton" />
      </ul>
    );
  }

  if (status !== "ready") return null;

  if (groups.length === 0) {
    return (
      <div className="empty">
        <h2>{hasGames ? "No games match" : "No games in the sheet yet"}</h2>
        <p>
          {hasGames
            ? "Try another name or tag."
            : "Add the first game and it will be written to the next row."}
        </p>
      </div>
    );
  }

  const indexOfGame = new Map(games.map((game, index) => [game, index]));

  return (
    <div className="sections" ref={sectionsRef}>
      {groups.map((group) => {
        const headingId = sectionId(group.title);
        const sort = sorts[group.title] ?? null;
        const showTags = groupHasTags(group.games, columns, roles);
        const seen = new Set<string>();
        const ordered = sortLocationGames(
          group.games,
          sort?.key === "tags" && !showTags ? null : sort,
          columns,
          roles,
        );
        return (
          <section
            key={group.title}
            className="location-section"
            aria-labelledby={headingId}
          >
            <div className="section-head">
              <div className="section-title">
                <h2 id={headingId}>{group.title}</h2>
                <SortPills
                  title={group.title}
                  sort={sort?.key === "tags" && !showTags ? null : sort}
                  showTags={showTags}
                  onSort={(key) =>
                    setSorts((current) => ({
                      ...current,
                      [group.title]: nextSectionSort(current[group.title] ?? null, key),
                    }))
                  }
                />
              </div>
              <p>{group.games.length}</p>
            </div>
            <ul className="grid">
              {ordered.flatMap((game) => {
                const box = boxFor(game, ordered, games, roles);
                if (!box || (box.main.id !== "" && seen.has(box.main.id))) return [];
                if (box.main.id) seen.add(box.main.id);
                const index = indexOfGame.get(box.main) ?? -1;
                return (
                  <GameCard
                    key={gameKey(box.main, index)}
                    game={box.main}
                    boxGames={box.contents}
                    columns={columns}
                    roles={roles}
                    onOpen={(item) => onOpen(item, indexOfGame.get(item) ?? -1)}
                    onEdit={(item) => onEdit(item, indexOfGame.get(item) ?? -1)}
                  />
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

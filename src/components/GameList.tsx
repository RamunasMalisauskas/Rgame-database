import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { GameCard } from "./GameCard.tsx";
import { SortPills } from "./SortPills.tsx";
import { useAlignBoxColumns } from "../lib/alignColumns.ts";
import {
  applyBoxOrder,
  currentBoxOrder,
  placeBox,
  saveBoxOrder,
  type BoxOrder,
} from "../lib/boxOrder.ts";
import { gameKey } from "../lib/gameFunctions.ts";
import {
  boxesFor,
  groupHasTags,
  locationGroupsForDrop,
  nextSectionSort,
  sectionForGame,
  sectionId,
  sortLocationGames,
  type ColumnRoles,
  type LocationGroup,
  type SectionSort,
  type SortKey,
} from "../lib/games.ts";
import type { Game } from "../types.ts";

type GameListProps = {
  status: "loading" | "ready" | "error";
  hasGames: boolean;
  groups: LocationGroup[];
  games: Game[];
  columns: string[];
  roles: ColumnRoles;
  canDrag: boolean;
  onOpen: (game: Game, index: number) => void;
  onEdit: (game: Game, index: number) => void;
  onMove: (game: Game, location: string) => void;
};

function allowDrop(event: DragEvent) {
  event.preventDefault();
  event.dataTransfer.dropEffect = "move";
}

function payloadId(event: DragEvent, fallback: string | null): string {
  return event.dataTransfer.getData("text/plain") || fallback || "";
}

export function GameList({
  status,
  hasGames,
  groups,
  games,
  columns,
  roles,
  canDrag,
  onOpen,
  onEdit,
  onMove,
}: GameListProps) {
  const [sorts, setSorts] = useState<Record<string, SectionSort | null>>({});
  const [order, setOrder] = useState<BoxOrder>(() => currentBoxOrder());
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<{ location: string; beforeId: string | null } | null>(null);
  const sectionsRef = useRef<HTMLDivElement>(null);
  const dragIdRef = useRef<string | null>(null);
  const dropRef = useRef<(location: string, beforeId: string | null, sourceId?: string | null) => void>(() => {});
  useAlignBoxColumns(sectionsRef, { status, groups, games, columns, roles, sorts, order });

  const indexOfGame = useMemo(
    () => new Map(games.map((game, index) => [game, index])),
    [games],
  );

  const boxesByLocation = useMemo(() => {
    const next: Record<string, ReturnType<typeof boxesFor>> = {};
    for (const group of groups) {
      const sort = sorts[group.title] ?? null;
      const showTags = groupHasTags(group.games, columns, roles);
      const ordered = sortLocationGames(
        group.games,
        sort?.key === "tags" && !showTags ? null : sort,
        columns,
        roles,
      );
      const boxes = boxesFor(ordered, games, roles);
      next[group.title] = sort ? boxes : applyBoxOrder(boxes, order[group.title]);
    }
    return next;
  }, [columns, games, groups, order, roles, sorts]);

  function clearDrag() {
    dragIdRef.current = null;
    setDragId(null);
    setOver(null);
  }

  function dropBox(location: string, beforeId: string | null, sourceId = dragId) {
    const boxId = sourceId || dragId;
    if (!boxId) {
      clearDrag();
      return;
    }
    const source = games.find((game) => game.id === boxId);
    if (!source) {
      clearDrag();
      return;
    }
    const from = sectionForGame(source, roles);
    const ids = (boxesByLocation[from] ?? []).map((box) => box.main.id);
    const current = ids.indexOf(boxId);
    const samePlace =
      from === location &&
      (beforeId === boxId ||
        (beforeId === null ? current === ids.length - 1 : current === ids.indexOf(beforeId) - 1));
    if (samePlace) {
      clearDrag();
      return;
    }
    const next = placeBox(order, boxesByLocation, from, location, boxId, beforeId);
    setOrder(next);
    saveBoxOrder(next);
    setSorts((current) => ({ ...current, [location]: null }));
    if (from !== location) onMove(source, location);
    clearDrag();
  }

  useEffect(() => {
    dragIdRef.current = dragId;
    dropRef.current = dropBox;
  });

  useEffect(() => {
    function locationOf(event: Event): string | null {
      if (!(event.target instanceof HTMLElement)) return null;
      return event.target.closest("[data-location-drop]")?.getAttribute("data-location-drop") ?? null;
    }
    function onOver(event: globalThis.DragEvent) {
      const title = locationOf(event);
      if (!title || !dragIdRef.current) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      setOver({ location: title, beforeId: null });
    }
    function onDropNav(event: globalThis.DragEvent) {
      const title = locationOf(event);
      if (!title || !dragIdRef.current) return;
      event.preventDefault();
      dropRef.current(title, null, event.dataTransfer?.getData("text/plain") || dragIdRef.current);
    }
    function onDragEnd() {
      dragIdRef.current = null;
      setDragId(null);
      setOver(null);
    }
    document.addEventListener("dragover", onOver);
    document.addEventListener("drop", onDropNav);
    document.addEventListener("dragend", onDragEnd);
    return () => {
      document.removeEventListener("dragover", onOver);
      document.removeEventListener("drop", onDropNav);
      document.removeEventListener("dragend", onDragEnd);
    };
  }, []);

  useEffect(() => {
    const nodes = document.querySelectorAll("[data-location-drop]");
    for (const node of nodes) {
      const title = node.getAttribute("data-location-drop");
      node.classList.toggle(
        "drop-over",
        Boolean(dragId && over?.location === title && over.beforeId === null),
      );
    }
  }, [dragId, over]);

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

  const shown = locationGroupsForDrop(groups, dragId !== null);

  return (
    <div className="sections" ref={sectionsRef}>
      {shown.map((group) => {
        const headingId = sectionId(group.title);
        const sort = sorts[group.title] ?? null;
        const showTags = groupHasTags(group.games, columns, roles);
        const boxes = boxesByLocation[group.title] ?? [];
        return (
          <section
            key={group.title}
            className={`location-section${over?.location === group.title ? " drop-over" : ""}`}
            aria-labelledby={headingId}
            onDragOver={(event) => {
              if (!dragId && !event.dataTransfer.types.includes("text/plain")) return;
              allowDrop(event);
              if (event.target instanceof HTMLElement && event.target.closest(".game-card")) return;
              setOver({ location: group.title, beforeId: null });
            }}
            onDrop={(event) => {
              allowDrop(event);
              if (event.target instanceof HTMLElement && event.target.closest(".game-card")) return;
              dropBox(group.title, null, payloadId(event, dragId));
            }}
          >
            <div className="section-head">
              <div className="section-title">
                <h2 id={headingId}>{group.title}</h2>
                {boxes.length > 0 ? (
                  <SortPills
                    title={group.title}
                    sort={sort?.key === "tags" && !showTags ? null : sort}
                    showTags={showTags}
                    onSort={(key: SortKey) =>
                      setSorts((current) => ({
                        ...current,
                        [group.title]: nextSectionSort(current[group.title] ?? null, key),
                      }))
                    }
                  />
                ) : null}
              </div>
              <p>{group.games.length}</p>
            </div>
            {boxes.length === 0 ? (
              <div className="drop-empty">Drop a box here</div>
            ) : (
              <ul className="grid">
                {boxes.map((box) => {
                  const index = indexOfGame.get(box.main) ?? -1;
                  const ids = boxes.map((item) => item.main.id);
                  const at = ids.indexOf(box.main.id);
                  const dropSide =
                    over?.location === group.title && over.beforeId === box.main.id
                      ? "before"
                      : over?.location === group.title &&
                          over.beforeId === (ids[at + 1] ?? null) &&
                          over.beforeId !== box.main.id
                        ? "after"
                        : null;
                  return (
                    <GameCard
                      key={gameKey(box.main, index)}
                      game={box.main}
                      boxGames={box.contents}
                      columns={columns}
                      roles={roles}
                      canDrag={canDrag && Boolean(box.main.id)}
                      dragging={dragId === box.main.id}
                      dropSide={dragId === box.main.id ? null : dropSide}
                      onOpen={(item) => onOpen(item, indexOfGame.get(item) ?? -1)}
                      onEdit={(item) => onEdit(item, indexOfGame.get(item) ?? -1)}
                      onDragStart={(event) => {
                        if (!box.main.id) {
                          event.preventDefault();
                          return;
                        }
                        if (event.target instanceof HTMLElement && event.target.closest("button")) {
                          event.preventDefault();
                          return;
                        }
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", box.main.id);
                        dragIdRef.current = box.main.id;
                        setDragId(box.main.id);
                      }}
                      onDragEnd={clearDrag}
                      onDragOver={(event) => {
                        const moving = dragId || dragIdRef.current;
                        if (!moving || moving === box.main.id) return;
                        allowDrop(event);
                        const rect = event.currentTarget.getBoundingClientRect();
                        const before = event.clientY < rect.top + rect.height / 2;
                        const beforeId = before ? box.main.id : (ids[at + 1] ?? null);
                        setOver({ location: group.title, beforeId });
                      }}
                      onDrop={(event) => {
                        allowDrop(event);
                        event.stopPropagation();
                        const rect = event.currentTarget.getBoundingClientRect();
                        const before = event.clientY < rect.top + rect.height / 2;
                        dropBox(
                          group.title,
                          before ? box.main.id : (ids[at + 1] ?? null),
                          payloadId(event, dragId || dragIdRef.current),
                        );
                      }}
                    />
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

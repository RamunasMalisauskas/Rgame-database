import { useRef, useState } from "react";
import { GameCard } from "./GameCard.tsx";
import { SortPills } from "./SortPills.tsx";
import { useAlignBoxColumns } from "../lib/alignColumns.ts";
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
  useAlignBoxColumns(sectionsRef, { status, groups, games, columns, roles, sorts });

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
                  onSort={(key: SortKey) =>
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

import type { DragEvent, MouseEvent } from "react";
import {
  columnNamed,
  expansionLabel,
  labelFor,
  pillsFor,
  textOf,
  titleOf,
  type ColumnRoles,
} from "../lib/games.ts";
import type { Game } from "../types.ts";

type GameCardProps = {
  game: Game;
  boxGames: Game[];
  columns: string[];
  roles: ColumnRoles;
  canDrag: boolean;
  dragging: boolean;
  dropSide: "before" | "after" | null;
  onOpen: (game: Game) => void;
  onEdit: (game: Game) => void;
  onDragStart: (event: DragEvent<HTMLLIElement>) => void;
  onDragEnd: () => void;
  onDragOver: (event: DragEvent<HTMLLIElement>) => void;
  onDrop: (event: DragEvent<HTMLLIElement>) => void;
};

function shownPills(game: Game, columns: string[], roles: ColumnRoles): string[] {
  return pillsFor(game, columns, roles).filter(
    (pill) => pill.toLowerCase() !== "combined",
  );
}

function hidesRating(pills: string[]): boolean {
  return pills.some(
    (pill) =>
      pill.toLowerCase() === "unplayed" || pill.toLowerCase() === "preordered",
  );
}

function keepClick(event: MouseEvent<HTMLElement>) {
  event.stopPropagation();
}

export function GameCard({
  game,
  boxGames,
  columns,
  roles,
  canDrag,
  dragging,
  dropSide,
  onOpen,
  onEdit,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: GameCardProps) {
  const title = titleOf(game, roles);
  const ratingColumn = columnNamed(columns, "rating");
  const rating = ratingColumn ? textOf(game[ratingColumn]).trim() : "";
  const pills = shownPills(game, columns, roles);
  const showRating = Boolean(ratingColumn) && !hidesRating(pillsFor(game, columns, roles));
  const className = [
    "card",
    "game-card",
    dragging ? "dragging" : "",
    dropSide === "before" ? "drop-before" : "",
    dropSide === "after" ? "drop-after" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <li
      className={className}
      draggable={canDrag}
      aria-grabbed={dragging}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div className="card-face">
        <div className="card-title-row">
          <button
            type="button"
            className="card-title-open"
            draggable={false}
            onMouseDown={keepClick}
            onClick={() => onOpen(game)}
          >
            <span className="card-title">{title}</span>
          </button>
          <button
            type="button"
            className="btn secondary card-edit"
            draggable={false}
            aria-label={`Edit ${title}`}
            onMouseDown={keepClick}
            onClick={() => onEdit(game)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
            </svg>
          </button>
        </div>
        {showRating || pills.length > 0 ? (
          <div className="card-open">
            {showRating && ratingColumn ? (
              <span className="card-rating">
                <span className="rating-pill">{rating || "—"}</span>
                <span className="card-rating-label">{labelFor(ratingColumn)}</span>
              </span>
            ) : null}
            {pills.length > 0 ? (
              <span className="card-pills">
                {pills.map((tag) => (
                  <span key={tag} className="pill">
                    {tag}
                  </span>
                ))}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      {boxGames.length > 0 ? (
        <ul className="box-games" aria-label="In the box">
          {boxGames.map((item) => {
            const itemPills = shownPills(item, columns, roles);
            const itemRating = ratingColumn ? textOf(item[ratingColumn]).trim() : "";
            return (
              <li key={item.id} className="box-game-row">
                <button
                  type="button"
                  className="box-game"
                  draggable={false}
                  onMouseDown={keepClick}
                  onClick={() => onOpen(item)}
                >
                  <span className="box-game-title">{expansionLabel(titleOf(item, roles))}</span>
                </button>
                {ratingColumn && !hidesRating(pillsFor(item, columns, roles)) ? (
                  <span className="box-game-rating">{itemRating || "—"}</span>
                ) : null}
                {itemPills.length > 0 ? (
                  <span className="card-pills">
                    {itemPills.map((tag) => (
                      <span key={tag} className="pill">
                        {tag}
                      </span>
                    ))}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </li>
  );
}

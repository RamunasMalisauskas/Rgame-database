import type { CellValue, Game } from "../types.ts";

export const DEFAULT_COLUMNS = [
  "id",
  "name",
  "rating",
  "tag",
  "location",
  "played",
  "willing to sell",
];

export const LOCATIONS = [
  "Vilnius",
  "Niauri",
  "At Friends",
  "Preordered",
] as const;

const NAME_KEYS = ["name", "title", "game", "gamename", "boardgame"];
const TAG_KEYS = ["tag", "tags", "category", "status", "genre"];
const NOTES_KEYS = [
  "notes",
  "note",
  "description",
  "comment",
  "comments",
  "rules",
];

export type ColumnRoles = {
  id: string;
  name: string | null;
  tag: string | null;
  location: string | null;
};

export function textOf(value: CellValue | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

function coerce(value: unknown): CellValue {
  if (value === null || value === undefined) return "";
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  return String(value);
}

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findColumn(columns: string[], candidates: string[]): string | null {
  const byKey = new Map(
    columns.map((column) => [normalizeKey(column), column]),
  );
  for (const candidate of candidates) {
    const match = byKey.get(candidate);
    if (match) return match;
  }
  return null;
}

export function normalizeGame(raw: Record<string, unknown>): Game {
  const game: Record<string, CellValue> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!key || key === "__proto__" || key === "constructor" || key === "prototype") continue;
    game[key] = coerce(value);
  }
  const idKey = Object.keys(game).find((key) => normalizeKey(key) === "id");
  return { ...game, id: idKey ? textOf(game[idKey]) : "" };
}

export function columnsFromGames(games: Game[]): string[] {
  const columns: string[] = [];
  for (const game of games) {
    const hasSeparateId = Object.keys(game).some(
      (key) => key !== "id" && normalizeKey(key) === "id",
    );
    for (const key of Object.keys(game)) {
      if (!key || columns.includes(key)) continue;
      if (key === "id" && hasSeparateId) continue;
      columns.push(key);
    }
  }
  return columns;
}

export function columnRoles(columns: string[]): ColumnRoles {
  return {
    id: findColumn(columns, ["id"]) ?? "id",
    name: findColumn(columns, NAME_KEYS),
    tag: findColumn(columns, TAG_KEYS),
    location: findColumn(columns, ["location", "place", "where"]),
  };
}

export function isLocationColumn(key: string): boolean {
  return normalizeKey(key) === "location";
}

const YES_NO_KEYS = ["played", "willingtosell"];

export function isYesNoColumn(key: string): boolean {
  return YES_NO_KEYS.includes(normalizeKey(key));
}

export function yesNoValue(value: string): "" | "yes" | "no" {
  const key = value.trim().toLowerCase();
  if (key === "yes") return "yes";
  if (key === "no") return "no";
  return "";
}

export function yesNoLabel(value: string): string {
  const key = yesNoValue(value);
  if (key === "yes") return "Yes";
  if (key === "no") return "No";
  return "—";
}

export function sectionId(title: string): string {
  return `location-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

export function locationSection(value: string): string {
  const key = value.trim().toLowerCase();
  if (!key) return "No location";
  if (key === "vilnius") return "Vilnius";
  if (key === "niauri") return "Niauri";
  if (key === "preordered") return "Preordered";
  if (key === "at friend" || key.startsWith("at ")) return "At Friends";
  return value.trim();
}

export function isPreordered(game: Game, roles: ColumnRoles): boolean {
  if (!roles.tag) return false;
  return splitTags(textOf(game[roles.tag])).some(
    (tag) => tag.toLowerCase() === "preordered",
  );
}

export function sectionForGame(game: Game, roles: ColumnRoles): string {
  if (isPreordered(game, roles)) return "Preordered";
  const raw = roles.location ? textOf(game[roles.location]).trim() : "";
  return roles.location ? locationSection(raw) : "Library";
}

export function friendLocationTag(game: Game, roles: ColumnRoles): string {
  if (!roles.location) return "";
  const raw = textOf(game[roles.location]).trim();
  if (locationSection(raw) !== "At Friends") return "";
  return raw;
}

export function locationChoices(current: string): string[] {
  const trimmed = current.trim();
  const known = LOCATIONS.some(
    (item) => item.toLowerCase() === trimmed.toLowerCase(),
  );
  if (!trimmed || known) return [...LOCATIONS];
  return [trimmed, ...LOCATIONS];
}

export type LocationGroup = {
  title: string;
  games: Game[];
};

export function groupByLocation(
  games: Game[],
  roles: ColumnRoles,
): LocationGroup[] {
  const buckets = new Map<string, Game[]>(
    LOCATIONS.map((title) => [title, []]),
  );
  const extraOrder: string[] = [];
  for (const game of games) {
    const title = sectionForGame(game, roles);
    const existing = buckets.get(title);
    if (existing) {
      existing.push(game);
    } else {
      buckets.set(title, [game]);
      extraOrder.push(title);
    }
  }
  const titles = roles.location ? [...LOCATIONS, ...extraOrder] : ["Library"];
  return titles
    .map((title) => ({
      title,
      games: [...(buckets.get(title) ?? [])].sort((a, b) =>
        titleOf(a, roles).localeCompare(titleOf(b, roles), undefined, {
          sensitivity: "base",
        }),
      ),
    }))
    .filter((group) => group.games.length > 0);
}

export function labelFor(key: string): string {
  if (/\s/.test(key)) return key;
  const spaced = key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function isLongText(key: string): boolean {
  return NOTES_KEYS.includes(normalizeKey(key));
}

export function splitTags(value: string): string[] {
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

const COMBINED_TAG = /^combined(?:#([^,]*))?$/i;

export function combinedLinkOf(value: string): string | null {
  for (const tag of splitTags(value)) {
    const match = COMBINED_TAG.exec(tag);
    if (!match) continue;
    return match[1]?.trim() ?? "";
  }
  return null;
}

export function userTagText(value: string): string {
  return splitTags(value)
    .filter((tag) => !COMBINED_TAG.test(tag))
    .join(", ");
}

export function tagsWithCombined(value: string, link: string | null): string {
  const tags = splitTags(value).filter((tag) => !COMBINED_TAG.test(tag));
  if (link !== null) tags.push(link ? `Combined#${link}` : "Combined");
  return tags.join(", ");
}

function combinedLink(game: Game, roles: ColumnRoles): string | null {
  if (!roles.tag) return null;
  return combinedLinkOf(textOf(game[roles.tag]));
}

export function combinedGroup(
  game: Game,
  games: Game[],
  roles: ColumnRoles,
): Game[] {
  if (!game.id || !roles.tag) return [game];
  const byId = new Map<string, Game>();
  for (const item of games) {
    if (item.id) byId.set(item.id, item);
  }
  if (!byId.has(game.id)) byId.set(game.id, game);
  const seen = new Set<string>();
  const queue = [game.id];
  const members: Game[] = [];
  while (queue.length > 0) {
    const id = queue.shift();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const current = byId.get(id);
    if (current) members.push(current);
    const link = current ? combinedLink(current, roles) : "";
    if (link && !seen.has(link)) queue.push(link);
    for (const other of byId.values()) {
      if (seen.has(other.id)) continue;
      if (combinedLink(other, roles) === id) queue.push(other.id);
    }
  }
  return members.length > 0 ? members : [game];
}

export function planBox(
  current: Game,
  memberIds: string[],
  games: Game[],
  roles: ColumnRoles,
): { memberIds: string[]; mainId: string; dropIds: string[] } {
  const selected = new Map<string, Game>();
  if (current.id) selected.set(current.id, current);
  for (const id of memberIds) {
    const found = games.find((game) => game.id === id);
    if (found?.id) selected.set(found.id, found);
  }
  const removed = new Set(
    combinedGroup(current, games, roles)
      .map((game) => game.id)
      .filter((id) => id && !selected.has(id)),
  );
  const merged = new Map<string, Game>();
  const touched = new Map<string, Game>();
  for (const game of selected.values()) {
    for (const member of combinedGroup(game, games, roles)) {
      if (!member.id) continue;
      touched.set(member.id, member);
      if (removed.has(member.id)) continue;
      merged.set(member.id, member);
    }
  }
  const members = [...merged.values()];
  const main = members.length >= 2 ? oldestGame(members, roles) : null;
  return {
    memberIds: main ? members.map((game) => game.id) : [],
    mainId: main?.id ?? "",
    dropIds: [...touched.keys()].filter(
      (id) => id !== current.id && !merged.has(id),
    ),
  };
}

function publishedYear(game: Game, roles: ColumnRoles): number | null {
  const matches = [...titleOf(game, roles).matchAll(/\((\d{1,4})\)/g)];
  if (matches.length === 0) return null;
  const year = Number(matches[matches.length - 1]?.[1]);
  return Number.isFinite(year) ? year : null;
}

export function compareGameAge(
  a: Game,
  b: Game,
  roles: ColumnRoles,
): number {
  const left = publishedYear(a, roles);
  const right = publishedYear(b, roles);
  if (left !== null && right !== null && left !== right) return left - right;
  if (left !== null && right === null) return -1;
  if (left === null && right !== null) return 1;
  return titleOf(a, roles).localeCompare(titleOf(b, roles), undefined, {
    sensitivity: "base",
    numeric: true,
  });
}

export function oldestGame(games: Game[], roles: ColumnRoles): Game | null {
  if (games.length === 0) return null;
  return games.reduce((oldest, game) =>
    compareGameAge(game, oldest, roles) < 0 ? game : oldest,
  );
}

export function expansionLabel(title: string): string {
  const bare = title.replace(/\s*\(\d{1,4}\)\s*$/, "").trim();
  const colon = bare.indexOf(":");
  if (colon === -1) return bare;
  const rest = bare.slice(colon + 1).trim();
  return rest || bare;
}

export type GameBox = {
  main: Game;
  contents: Game[];
};

export function boxFor(
  game: Game,
  sectionGames: Game[],
  games: Game[],
  roles: ColumnRoles,
): GameBox | null {
  const members = combinedGroup(game, games, roles);
  const main = members.length >= 2 ? oldestGame(members, roles) : game;
  if (!main) return null;
  const mainInSection = sectionGames.some((item) => item.id === main.id);
  if (mainInSection && game.id !== main.id) return null;
  return {
    main,
    contents: members
      .filter((item) => item.id !== main.id)
      .sort((a, b) => compareGameAge(a, b, roles)),
  };
}

export function boxesFor(
  sectionGames: Game[],
  games: Game[],
  roles: ColumnRoles,
): GameBox[] {
  const seen = new Set<string>();
  const boxes: GameBox[] = [];
  for (const game of sectionGames) {
    const box = boxFor(game, sectionGames, games, roles);
    if (!box || (box.main.id !== "" && seen.has(box.main.id))) continue;
    if (box.main.id) seen.add(box.main.id);
    boxes.push(box);
  }
  return boxes;
}

export function patchForLocation(
  game: Game,
  title: string,
  roles: ColumnRoles,
): Record<string, string> | null {
  if (!roles.location) return null;
  const patch: Record<string, string> = { [roles.location]: title };
  if (!roles.tag) return patch;
  const current = textOf(game[roles.tag]);
  const link = combinedLinkOf(current);
  const tags = splitTags(userTagText(current)).filter(
    (tag) => tag.toLowerCase() !== "preordered",
  );
  if (title === "Preordered") tags.push("preordered");
  patch[roles.tag] = tagsWithCombined(tags.join(", "), link);
  return patch;
}

export function locationGroupsForDrop(
  groups: LocationGroup[],
  dragging: boolean,
): LocationGroup[] {
  if (!dragging) return groups;
  const byTitle = new Map(groups.map((group) => [group.title, group]));
  const known = new Set<string>(LOCATIONS);
  const extras = groups.filter((group) => !known.has(group.title));
  return [
    ...LOCATIONS.map(
      (title) => byTitle.get(title) ?? { title, games: [] as Game[] },
    ),
    ...extras,
  ];
}

export function columnNamed(
  columns: string[],
  name: string,
): string | undefined {
  const key = normalizeKey(name);
  return columns.find((column) => normalizeKey(column) === key);
}

export function titleOf(game: Game, roles: ColumnRoles): string {
  if (roles.name) {
    const title = textOf(game[roles.name]).trim();
    if (title) return title;
  }
  for (const [key, value] of Object.entries(game)) {
    if (normalizeKey(key) === "id") continue;
    const text = textOf(value).trim();
    if (text) return text;
  }
  return game.id ? `Game ${game.id}` : "Untitled game";
}

export type SortKey = "name" | "rating" | "tags";
export type SortDir = "asc" | "desc";
export type SectionSort = { key: SortKey; dir: SortDir };

export function nextSectionSort(
  current: SectionSort | null,
  key: SortKey,
): SectionSort | null {
  if (!current || current.key !== key) return { key, dir: "asc" };
  if (current.dir === "asc") return { key, dir: "desc" };
  return null;
}

function byName(a: Game, b: Game, roles: ColumnRoles): number {
  return titleOf(a, roles).localeCompare(titleOf(b, roles), undefined, {
    sensitivity: "base",
    numeric: true,
  });
}

function ratingValue(game: Game, columns: string[]): number | null {
  const column = columnNamed(columns, "rating");
  if (!column) return null;
  const text = textOf(game[column]).trim();
  if (!text) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

function shownRating(
  game: Game,
  columns: string[],
  roles: ColumnRoles,
): number | null {
  const hidden = pillsFor(game, columns, roles).some(
    (pill) =>
      pill.toLowerCase() === "unplayed" || pill.toLowerCase() === "preordered",
  );
  if (hidden) return null;
  return ratingValue(game, columns);
}

function tagSortKey(
  game: Game,
  columns: string[],
  roles: ColumnRoles,
): string {
  const pills = pillsFor(game, columns, roles);
  if (pills.length === 0) return "";
  return [...pills]
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    .join("\u0000");
}

export function groupHasTags(
  games: Game[],
  columns: string[],
  roles: ColumnRoles,
): boolean {
  return games.some((game) => pillsFor(game, columns, roles).length > 0);
}

export function sortLocationGames(
  games: Game[],
  sort: SectionSort | null,
  columns: string[],
  roles: ColumnRoles,
): Game[] {
  const copy = [...games];
  const name = (a: Game, b: Game) => byName(a, b, roles);
  if (!sort || sort.key === "name") {
    copy.sort((a, b) => {
      const cmp = name(a, b);
      return !sort || sort.dir === "asc" ? cmp : -cmp;
    });
    return copy;
  }
  if (sort.key === "rating") {
    copy.sort((a, b) => {
      const left = shownRating(a, columns, roles);
      const right = shownRating(b, columns, roles);
      if (left === null && right === null) return name(a, b);
      if (left === null) return 1;
      if (right === null) return -1;
      const cmp = left - right;
      return (sort.dir === "asc" ? cmp : -cmp) || name(a, b);
    });
    return copy;
  }
  copy.sort((a, b) => {
    const left = tagSortKey(a, columns, roles);
    const right = tagSortKey(b, columns, roles);
    const cmp = left.localeCompare(right, undefined, { sensitivity: "base" });
    return (sort.dir === "asc" ? cmp : -cmp) || name(a, b);
  });
  return copy;
}

export function pillsFor(
  game: Game,
  columns: string[],
  roles: ColumnRoles,
): string[] {
  const seen = new Set<string>();
  const tags = (roles.tag ? splitTags(textOf(game[roles.tag])) : [])
    .map((tag) => (COMBINED_TAG.test(tag) ? "Combined" : tag))
    .filter((tag) => {
      const key = tag.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const place = friendLocationTag(game, roles);
  const sellColumn = columnNamed(columns, "willingtosell");
  const playedColumn = columnNamed(columns, "played");
  const forSale =
    sellColumn && textOf(game[sellColumn]).trim().toLowerCase() === "yes"
      ? labelFor(sellColumn)
      : "";
  const unplayed =
    playedColumn && textOf(game[playedColumn]).trim().toLowerCase() === "no"
      ? "unplayed"
      : "";
  const extras = [place, forSale, unplayed].filter(
    (pill) =>
      pill && !tags.some((tag) => tag.toLowerCase() === pill.toLowerCase()),
  );
  return [...tags, ...extras];
}

function sortedTags(tags: Iterable<string>): string[] {
  const unique = new Map<string, string>();
  for (const tag of tags) {
    const key = tag.toLowerCase();
    if (!unique.has(key)) unique.set(key, tag);
  }
  return [...unique.values()].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );
}

export function storedTags(games: Game[], roles: ColumnRoles): string[] {
  if (!roles.tag) return [];
  const tags: string[] = [];
  for (const game of games) {
    tags.push(
      ...splitTags(textOf(game[roles.tag])).filter((tag) => !COMBINED_TAG.test(tag)),
    );
  }
  return sortedTags(tags);
}

export function collectTags(
  games: Game[],
  columns: string[],
  roles: ColumnRoles,
): string[] {
  const tags: string[] = [];
  for (const game of games) tags.push(...pillsFor(game, columns, roles));
  return sortedTags(tags);
}

export function hasUntagged(
  games: Game[],
  columns: string[],
  roles: ColumnRoles,
): boolean {
  return games.some((game) => pillsFor(game, columns, roles).length === 0);
}

export function filterGames(
  games: Game[],
  query: string,
  tag: string,
  columns: string[],
  roles: ColumnRoles,
): Game[] {
  const needle = query.trim().toLowerCase();
  return games.filter((game) => {
    if (tag !== "all") {
      const tags = pillsFor(game, columns, roles);
      if (tag === "__untagged__") {
        if (tags.length > 0) return false;
      } else if (
        !tags.some((item) => item.toLowerCase() === tag.toLowerCase())
      ) {
        return false;
      }
    }
    if (!needle) return true;
    if (titleOf(game, roles).toLowerCase().includes(needle)) return true;
    return Object.entries(game).some(([key, value]) => {
      if (key === "id" && roles.id !== "id") return false;
      return textOf(value).toLowerCase().includes(needle);
    });
  });
}

export function formatCell(value: CellValue | undefined): string {
  const text = textOf(value).trim();
  if (!text) return "—";
  if (value === true) return "Yes";
  if (value === false) return "No";
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const date = new Date(text);
    if (!Number.isNaN(date.getTime())) return date.toLocaleDateString();
  }
  return text;
}

export function draftFromGame(
  game: Game,
  columns: string[],
): Record<string, string> {
  const draft: Record<string, string> = {};
  for (const column of columns) draft[column] = textOf(game[column]);
  return draft;
}

export function emptyDraft(columns: string[]): Record<string, string> {
  const draft: Record<string, string> = {};
  for (const column of columns) draft[column] = "";
  return draft;
}

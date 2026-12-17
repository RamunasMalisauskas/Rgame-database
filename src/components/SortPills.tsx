import {
  type SectionSort,
  type SortKey,
} from "../lib/games.ts";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "name", label: "name" },
  { key: "rating", label: "rating" },
  { key: "tags", label: "tags" },
];

function sortMark(sort: SectionSort | null, key: SortKey): string {
  if (!sort || sort.key !== key) return "↑↓";
  return sort.dir === "asc" ? "↑" : "↓";
}

type SortPillsProps = {
  title: string;
  sort: SectionSort | null;
  showTags: boolean;
  onSort: (key: SortKey) => void;
};

export function SortPills({ title, sort, showTags, onSort }: SortPillsProps) {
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

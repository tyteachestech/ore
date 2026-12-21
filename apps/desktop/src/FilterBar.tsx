import { useRef, useState, type ReactElement } from "react";
import { Check, ChevronRight, ListFilter, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { Hint } from "./Hint";
import { more } from "./more";
import type { Item, Skill } from "./ore";
import { SkillIcon } from "./IconPicker";
import { FIELDS, kindLabel, options, settled, summary, toggle, type Field, type Filter } from "./filters";

type Props = { items: Item[]; skills: Skill[]; filters: Filter[]; onChange: (f: Filter[]) => void; /** Where focus goes when a list closes: the search, so typing carries on. */ back?: () => void };

const has = (label: string, q: string) => label.toLowerCase().includes(q.trim().toLowerCase());

/** Linear's filter menu: pick a field, then any of its values; picking keeps it open, so several can be
 *  picked, and ⌫ in the empty search goes back to the fields. */
function FilterPicker({ start, children, ...p }: Props & { start?: Field; children: ReactElement }) {
  const { items, skills, filters, onChange } = p;
  const [open, setOpen] = useState(false);
  const [field, setField] = useState<Field | undefined>(start);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  // A click elsewhere keeps the focus it gave (Radix's own rule); Esc or a pick hands it back to the search.
  const outside = useRef(false);
  const skill = (id: string) => skills.find((k) => k.id === id);
  const picked = filters.find((f) => f.field === field)?.values ?? [];
  const opts = open && field ? options(items, field, (id) => skill(id)?.name ?? id).filter((o) => has(o.label, query)) : [];
  const meta = FIELDS.find((f) => f.id === field);
  // The row the keys are on. When it leaves the list (a field was opened, a search narrowed it), the first row
  // takes over, as in Linear: cmdk would keep pointing at the gone row, and Enter would pick nothing.
  const [sel, setSel] = useState("");
  const fields = field ? [] : FIELDS.filter((f) => has(f.label, query));
  const rows = field ? opts.map((o) => `v:${o.value}`) : fields.map((f) => f.id);
  const on = rows.includes(sel) ? sel : rows[0] ?? "";
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setField(start);
          setQuery("");
          setSel("");
        } else if (settled(filters) !== filters) onChange(settled(filters));
      }}
    >
      <PopoverTrigger asChild>{children}</PopoverTrigger>
        <PopoverContent className="popover menu filter-menu w-64 p-0" side="bottom" align="start" sideOffset={4} collisionPadding={8} onInteractOutside={() => (outside.current = true)}
          onCloseAutoFocus={(e) => {
            if (p.back && !outside.current) (e.preventDefault(), p.back());
            outside.current = false;
          }}
        >
          <Command label="Filter" loop shouldFilter={false} value={on} onValueChange={setSel}>
            <CommandInput
              ref={input}
              className="menu-input font-sans"
              placeholder={meta ? `Find ${meta.plural}…` : "Filter by…"}
              value={query}
              onValueChange={setQuery}
              onKeyDown={(e) => {
                if (e.key === "Backspace" && !query && field) {
                  e.preventDefault();
                  setField(undefined);
                }
              }}
              autoFocus
            />
            <CommandList ref={more} className="p-1">
              {fields.map((f) => (
                <CommandItem key={f.id} value={f.id} onSelect={() => (setField(f.id), setQuery(""), input.current?.focus())}>
                  <span className="menu-label">{f.label}</span>
                  <ChevronRight className="sub-caret ml-auto" aria-hidden="true" />
                </CommandItem>
              ))}
              {opts.map((o) => {
                const k = field === "skill" ? skill(o.value) : undefined;
                return (
                  <CommandItem key={o.value} value={`v:${o.value}`} onSelect={() => (onChange(toggle(filters, field!, o.value, true)), input.current?.focus())}>
                    {k && <SkillIcon icon={k.icon} color={k.color} dot className="palette-icon" />}
                    <span className="menu-label">{o.label}</span>
                    <span className="filter-n">{o.n}</span>
                    <span className="check flex justify-end">{picked.includes(o.value) && <Check aria-hidden="true" />}</span>
                  </CommandItem>
                );
              })}
              {field && !opts.length && <CommandEmpty>No {meta!.plural} match</CommandEmpty>}
              {!field && !fields.length && <CommandEmpty>No filters match</CommandEmpty>}
            </CommandList>
          </Command>
        </PopoverContent>
    </Popover>
  );
}

/** The faint Filter word at the search field's right end (Raycast, Linear's search). */
export function FilterButton(p: Props) {
  return (
    <FilterPicker {...p}>
      <Button variant="ghost" size="xs" className="filter-add m-0 font-sans text-xs text-muted-foreground" aria-label="Filter by kind, skill or author">
        <ListFilter aria-hidden="true" />
        Filter
      </Button>
    </FilterPicker>
  );
}

/** One tag per field filtered, inside the search field: its values open its list again, × lets it go, and
 *  ⌫ in the empty search takes the last one off (a token field, Raycast's). */
export function FilterTags(p: Props) {
  const label = (field: Field) => (v: string) => (field === "skill" ? (v ? p.skills.find((k) => k.id === v)?.name ?? v : "No skill") : field === "kind" ? kindLabel(v) : v);
  return p.filters.map((f) => {
    const name = FIELDS.find((x) => x.id === f.field)!.label;
    return (
      <span key={f.field} className="filter-tag h-6 rounded-md border border-solid border-border bg-secondary font-sans text-xs text-secondary-foreground">
        <FilterPicker {...p} start={f.field}>
          <button className="filter-tag-open" aria-label={`${name}: ${summary(f, label(f.field))}`}>
            {summary(f, label(f.field))}
          </button>
        </FilterPicker>
        <Hint text={`Remove the ${name.toLowerCase()} filter`}>
          <button className="filter-tag-x" aria-label={`Remove the ${name.toLowerCase()} filter`} onClick={() => (p.onChange(p.filters.filter((x) => x !== f)), p.back?.())}>
            <X className="size-3" aria-hidden="true" />
          </button>
        </Hint>
      </span>
    );
  });
}

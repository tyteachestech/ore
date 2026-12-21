import { ChevronRight, FileText, House, Layers, Plus, Rss, Search } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import { watchMore } from "./more";
import { keepKeysIn, label, useKeymap } from "./keys";
import {
  closestCenter, defaultDropAnimationSideEffects, DndContext, DragOverlay, pointerWithin, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type DragOverEvent, type DragStartEvent, type DropAnimation, type UniqueIdentifier,
} from "@dnd-kit/core";
import { RowSensor, dropWithin } from "./drag";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Hint } from "./Hint";
import { MoreButton, WithMenu, type MenuAction } from "./Menu";
import { isOther, tidyCollection } from "../../../packages/core/src/collection-name";
import { SkillIcon } from "./IconPicker";
import { useSideCursor } from "./SideCursor";
import { ore, opt, type Skill } from "./ore";
import { layoutOf, sidebarGroups, skillGroups, UNGROUPED, type SkillLayout } from "./Skills";
import { errorText, load, save } from "./util";
import { focusQuietly } from "./focus-near";

/* The shadcn trial: drawn as shadcn's Sidebar (its menu button, group label and menu action, their classes as its
   registry writes them), on Ore's own rows. The component itself isn't used: its provider takes ⌘B on every screen
   (the note's Bold) and its menu button can't render without that provider. */
const BUTTON = "h-8 gap-2 rounded-md px-2 text-sm text-sidebar-foreground outline-hidden ring-sidebar-ring focus-visible:ring-2 [&>svg]:size-4 [&>svg]:shrink-0";
/** A row's fill: hovered, open (quieter while one of its sources is open), the target of a drop. */
const row = (on: boolean, within: boolean, busy?: boolean) =>
  cn("hover:bg-sidebar-accent hover:text-sidebar-accent-foreground", on && !busy && (within ? "bg-sidebar-accent/60 shadow-none" : "bg-sidebar-accent text-sidebar-accent-foreground font-medium shadow-none"));
const GROUP_LABEL = "side-label h-8 rounded-md px-2 text-xs font-medium text-sidebar-foreground/70 outline-hidden ring-sidebar-ring hover:text-sidebar-foreground focus-visible:ring-2";
const ACTION = "size-5 rounded-md p-0 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground [&>svg]:size-4";

const CLOSED = "ore.side-closed";
const ARCHIVED_OPEN = "ore.side-archived-open";
function closedGroups(): string[] {
  try {
    const v: unknown = JSON.parse(load(CLOSED) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** A collection's group id for dnd-kit; skill ids are plain skill ids. */
const GROUP = "group:";
const groupId = (collection: string) => GROUP + collection;
const isGroup = (id: UniqueIdentifier) => String(id).startsWith(GROUP);

type Group = ReturnType<typeof skillGroups>[number];

/** Rows slide out of the way and the lifted row settles into its slot, as tabs do in Dia and Arc. */
const SETTLE: DropAnimation = { duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)", sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: "0" } } }) };

/** Skills by collection, Notion-style: a header collapses its group, and its + (on hover) names a new
 *  skill in place. Skills and collections move by drag, Dia-style: the row lifts at once, a slot opens
 *  where it will land and the other rows slide aside; a skill drops into, out of and within any
 *  collection. Icons sit bare (Dia, Notion); the open skill's row takes its color, as Dia tints a space,
 *  and holds a fainter tint while one of its sources is open. */
export function Sidebar({ skills, skill, within, onSearch, home, onHome, feed, onFeed, loose, noSkill, onNoSkill, hidden, peek, drop, onPointer, onOpen, menu, onCreated, onError, newSkill: asked, collection: wanted, onArrange, onDeleteCollection }: {
  /** A collection ⌘K found: the keys go to its header, or its name opens to rename. `n` counts the asks. */
  collection?: { name: string; rename: boolean; n: number };
  skills: Skill[];
  skill: string | null;
  /** A source is open: the selected row is where it sits, so it takes a quieter tint than its own page. */
  within: boolean;
  onSearch: () => void;
  home: boolean;
  onHome: () => void;
  /** The Feed is open (posts from the blogs and newsletters he follows). */
  feed: boolean;
  onFeed: () => void;
  /** Some sources are filed under no skill: they get a row of their own under All sources (Zotero's
   *  Unfiled Items, Raindrop's Unsorted), so one read with no skill behind it has a place to be found. */
  loose: boolean;
  /** That list is open, or a source with no skill is. */
  noSkill: boolean;
  onNoSkill: () => void;
  hidden: boolean;
  /** Floating over the content while the sidebar is collapsed; reports the pointer entering and leaving. */
  peek: boolean;
  /** While files are dragged in: the skill they would go to ("" for no skill), ringed. */
  drop?: string;
  onPointer: (over: boolean) => void;
  onOpen: (id: string | null) => void;
  /** A skill's actions, on right-click and its ⋯. */
  menu: (s: Skill) => MenuAction[];
  /** `open` false: made after he left its name field, so its page doesn't open over where he went. */
  onCreated: (s: Skill, open?: boolean) => void;
  /** Says why a write failed once the field that asked for it has gone. */
  onError?: (why: string) => void;
  /** Counts up each time the command palette's New skill… is run: the name field opens at the top. */
  newSkill?: number;
  /** A new sidebar layout: a skill or collection moved, or a collection renamed. `step` names a step
   *  taken from a menu or a name field, which gets a toast with Undo (a drag shows its result in place). */
  onArrange: (layout: SkillLayout, step?: string) => Promise<boolean> | void;
  /** Removes a collection; its skills move to the ungrouped ones. */
  onDeleteCollection: (collection: string) => void;
}) {
  const sensors = useSensors(useSensor(RowSensor, { activationConstraint: { distance: 4 } }));
  // D173: archived skills leave the list for a folded Archived group at the bottom; every layout written
  // puts them back in their collections (`arrange`), so a drag or rename never loses one.
  // The skills in no collection come first here (D36 as amended 2026-11-20): a new skill is named at the
  // top, in sight however long the list is, and dragged from there into its collection.
  const groups = useMemo((): Group[] => sidebarGroups(skills).map(({ bare: _, ...g }) => g), [skills]);
  const archived = skills.filter((s) => s.archived);
  const [archivedOpen, setArchivedOpen] = useState(() => load(ARCHIVED_OPEN) === "1");
  const arrange = (layout: SkillLayout, step?: string, renamed?: { from: string; to: string }): Promise<boolean> | void => {
    const out = layout.map((g) => ({ ...g, skills: [...g.skills] }));
    for (const s of archived) {
      const c = s.collection && renamed?.from === s.collection ? renamed.to : (s.collection ?? "");
      const g = out.find((x) => x.collection === c);
      if (g) g.skills.push(s.id);
      else out.push({ collection: c, skills: [s.id] });
    }
    return onArrange(out, step);
  };
  // While dragging: the layout as it would be if dropped now.
  const [draft, setDraft] = useState<Group[] | null>(null);
  const [active, setActive] = useState<UniqueIdentifier | null>(null);
  const [closed, setClosed] = useState(closedGroups);
  // The group whose New skill field is open, by collection ("" is the ungrouped one): a name can change
  // under it (the lone "Skills" group becomes "Other" once the skills load), a collection can't.
  const [adding, setAdding] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  /** A rename that was refused: the field opens again with what he typed (Codex UX sweep 5). */
  const [renameDraft, setRenameDraft] = useState<string | null>(null);
  /** A collection just renamed: its name takes focus once its section is there under that name. */
  const focusName = useRef<string | null>(null);
  useEffect(() => {
    const want = focusName.current;
    if (!want) return;
    const head = [...document.querySelectorAll<HTMLElement>(".sidebar .side-label")].find((h) => h.querySelector(".side-label-text")?.textContent === want);
    if (!head) return;
    focusName.current = null;
    if (!document.activeElement || document.activeElement === document.body) head.focus({ preventScroll: true });
  });
  // A group that exists only while its first skill is named: a new collection, or "Other" when
  // every skill is in one ("" names it). It is saved with that skill, so Esc leaves nothing behind.
  const [fresh, setFresh] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const marked = skills.some((s) => s.icon || s.color);
  const base = draft ?? groups;
  const freshGroup = fresh !== null && !base.some((g) => g.collection === fresh) ? { name: fresh || UNGROUPED, collection: fresh, skills: [] } : null;
  const shown = freshGroup ? (fresh ? [...base, freshGroup] : [freshGroup, ...base]) : base;
  const named = groups.filter((g) => g.collection);

  const setClosedSaved = (next: string[]) => {
    setClosed(next);
    save(CLOSED, JSON.stringify(next));
  };
  const toggle = (name: string) => setClosedSaved(closed.includes(name) ? closed.filter((n) => n !== name) : [...closed, name]);
  // Beside collections, the skills in none have no header (Tyler, 2026-11-20): they sit at the top like
  // Notion's loose pages, so there is nothing to fold them with and they are always open.
  const bare = (g: Group) => !g.collection && shown.some((x) => x.collection);
  const isOpen = (g: Group) => bare(g) || !closed.includes(g.name) || adding === g.collection;

  const groupOf = (list: Group[], id: UniqueIdentifier) =>
    isGroup(id) ? list.findIndex((g) => groupId(g.collection) === id) : list.findIndex((g) => g.skills.some((s) => s.id === id));

  // A dragged collection only meets other collections. A dragged skill meets the row under the
  // pointer, or the group (header, collapsed or empty) when no row is.
  const collide: CollisionDetection = dropWithin(() => nav.current, (args) => {
    if (active !== null && isGroup(active)) return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => isGroup(c.id)) });
    const hits = pointerWithin(args);
    const row = hits.find((h) => !isGroup(h.id));
    if (row) return [row];
    if (hits.length) return [hits[0]!];
    return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => !isGroup(c.id)) });
  });

  const onDragStart = ({ active: a }: DragStartEvent) => {
    setActive(a.id);
    setDraft(groups);
  };
  // A skill crossing into another group joins it at the row it is over (or the end), so the slot
  // opens there while the drag is still going.
  const onDragOver = ({ active: a, over }: DragOverEvent) => {
    if (!over || isGroup(a.id) || !draft) return;
    const from = groupOf(draft, a.id);
    const to = groupOf(draft, over.id);
    if (from < 0 || to < 0 || from === to) return;
    const moving = draft[from]!.skills.find((s) => s.id === a.id)!;
    const target = draft[to]!.skills;
    const at = isGroup(over.id) || !isOpen(draft[to]!) ? target.length : Math.max(0, target.findIndex((s) => s.id === over.id));
    setDraft(draft.map((g, i) =>
      i === from ? { ...g, skills: g.skills.filter((s) => s.id !== a.id) } : i === to ? { ...g, skills: [...target.slice(0, at), moving, ...target.slice(at)] } : g));
  };
  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    // Let go over nothing (off the sidebar): nothing moves, not even a group it crossed on the way.
    if (!over) return onDragCancel();
    let next = draft ?? groups;
    if (isGroup(a.id)) {
      const from = groupOf(next, a.id);
      const to = groupOf(next, over.id);
      // The ungrouped skills always come first.
      if (from >= 0 && to >= 0 && next[to]!.collection) next = arrayMove(next, from, to);
    } else if (!isGroup(over.id)) {
      const g = groupOf(next, a.id);
      if (g >= 0 && g === groupOf(next, over.id)) {
        const list = next[g]!.skills;
        next = next.map((x, i) => (i === g ? { ...x, skills: arrayMove(list, list.findIndex((s) => s.id === a.id), list.findIndex((s) => s.id === over.id)) } : x));
      }
    }
    setActive(null);
    setDraft(null);
    const layout = layoutOf(next.filter((g) => g.collection || g.skills.length));
    if (JSON.stringify(layout) !== JSON.stringify(layoutOf(groups.filter((g) => g.collection || g.skills.length)))) arrange(layout);
  };
  const onDragCancel = () => {
    setActive(null);
    setDraft(null);
  };

  const rename = (g: Group, name: string) => {
    setRenaming(null);
    setRenameDraft(null);
    const v = tidyCollection(name);
    if (!v || v === g.collection) return;
    const wasClosed = closed.includes(g.name);
    if (wasClosed) setClosedSaved(closed.map((n) => (n === g.name ? v : n)));
    // The section remounts under its new name: focus goes to that name once it is there (not to <body>).
    focusName.current = v;
    void Promise.resolve(arrange(layoutOf(groups.map((x) => (x === g ? { ...x, collection: v } : x))), `Renamed collection “${g.collection}” to “${v}”`, { from: g.collection, to: v })).then((ok) => {
      if (ok !== false) return;
      // Refused: the old name is back, folded as it was, and the field opens again with what he typed.
      if (wasClosed) setClosedSaved(closedGroups().map((n) => (n === v ? g.name : n)));
      focusName.current = null;
      setRenameDraft(v);
      setRenaming(g.collection);
    });
  };
  // Finder's New Folder: the name field opens where collections end, Enter makes it and names its
  // first skill (a collection is the skills in it), Esc or clicking away drops it (a click away can't
  // go on to name the skill without taking focus back from where he clicked).
  const nameCollection = (name: string) => {
    setNaming(false);
    const v = tidyCollection(name);
    if (!v) return;
    // "Other" is where skills in no collection already go.
    if (isOther(v)) return newSkill();
    const existing = groups.find((g) => g.collection.toLowerCase() === v.toLowerCase());
    if (!existing) setFresh(v);
    setAdding(existing?.collection ?? v);
  };
  const newSkill = () => {
    if (!groups.some((g) => !g.collection)) setFresh("");
    setAdding("");
  };
  useEffect(() => {
    if (asked) newSkill();
  }, [asked]);
  // Each ask once: a sidebar mounted again later never replays the last one.
  const answered = useRef(wanted?.n);
  useEffect(() => {
    if (!wanted || wanted.n === answered.current || !groups.some((g) => g.collection === wanted.name)) return;
    answered.current = wanted.n;
    if (wanted.rename) return setRenaming(wanted.name);
    // After the palette has given the keys back to where they were.
    const t = setTimeout(() => {
      const head = [...document.querySelectorAll<HTMLElement>(".sidebar button.side-label")].find((h) => h.querySelector(".side-label-text")?.textContent === wanted.name);
      head?.scrollIntoView({ block: "nearest" });
      head?.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(t);
  }, [wanted?.n]);
  // Right-click on the sidebar around the rows, as on Finder's or Notion's sidebar.
  const spaceMenu: MenuAction[] = [
    { id: "new-skill", label: "New skill", run: newSkill },
    { id: "new-collection", label: "New collection", run: () => setNaming(true) },
  ];
  const nudge = (g: Group, by: number) => {
    const i = groups.indexOf(g);
    arrange(layoutOf(arrayMove(groups, i, i + by)), `Moved “${g.name}” ${by < 0 ? "up" : "down"}`);
  };
  const groupMenu = (g: Group): MenuAction[] => {
    const i = named.indexOf(g);
    return [
      { id: "new", label: "New skill", run: () => setAdding(g.collection) },
      ...(g.collection
        ? [
            { id: "rename", label: "Rename…", run: () => setRenaming(g.collection) },
            ...(i > 0 ? [{ id: "up", label: "Move up", run: () => nudge(g, -1) }] : []),
            ...(i < named.length - 1 ? [{ id: "down", label: "Move down", run: () => nudge(g, 1) }] : []),
            { id: "delete", label: "Delete collection", danger: true, divider: true, run: () => onDeleteCollection(g.collection) },
          ]
        : []),
    ];
  };

  const lifted = active === null ? null : isGroup(active) ? shown.find((g) => groupId(g.collection) === active) : skills.find((s) => s.id === active);

  const namingField = (
    <div className="side-section" key="naming">
      <div className="side-head">
        <RenameField value="" label="New collection name" placeholder="Collection name" blurSaves={false} onSave={nameCollection} onCancel={() => setNaming(false)} />
      </div>
    </div>
  );

  const nav = useRef<HTMLElement>(null);
  const none = noSkill && !home && !feed && !skill;
  const cursor = useSideCursor(nav, home ? "home" : feed ? "feed" : skill ?? (none ? "none" : "all"));
  const roving = useRoving(nav);
  const shortcut = label(useKeymap().palette);
  useEffect(() => (nav.current ? watchMore(nav.current) : undefined), []);

  return (
    <WithMenu actions={spaceMenu}>
    <nav
      ref={nav}
      onPointerDown={cursor.onPointerDown}
      onFocus={roving.onFocus}
      onKeyDown={roving.onKeyDown}
      className={cn("sidebar ui bg-sidebar px-2 text-sidebar-foreground [--bg-side:var(--ui-sidebar)]", peek && "peek rounded-r-xl border border-l-0 border-sidebar-border shadow-lg", within && "within", active !== null && "sorting")}
      aria-label="Skills"
      hidden={hidden}
      onMouseEnter={peek ? () => onPointer(true) : undefined}
      onMouseLeave={peek ? () => onPointer(false) : undefined}
    >
      <Hint text="Search sources or run a command" keys="palette" side="right" through>
        <button className={cn("side-main side-search mx-0 mb-3 w-full text-muted-foreground bg-background shadow-[0_0_0_1px_var(--ui-sidebar-border)] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground", BUTTON)} onClick={(e) => {
          // WebKit doesn't focus a clicked button. Give Esc an opener to come back to.
          focusQuietly(e.currentTarget);
          onSearch();
        }}>
          <Search aria-hidden="true" />
          <span className="label">Search</span>
          {shortcut && <Kbd className="ml-auto" aria-hidden="true">{shortcut}</Kbd>}
        </button>
      </Hint>
      <Hint text="Home" keys="home" side="right">
        <button className={cn("side-item side-main", home && "on", BUTTON, row(home, false))} aria-pressed={home} onClick={onHome}>
          {marked && (
            <span className="mark" aria-hidden="true">
              <House className="size-4" />
            </span>
          )}
          <span className="label">Home</span>
        </button>
      </Hint>
      <Hint text="Feed" keys="go-feed" side="right">
        <button className={cn("side-item side-main", feed && "on", BUTTON, row(feed, false))} aria-pressed={feed} onClick={onFeed}>
          {marked && (
            <span className="mark" aria-hidden="true">
              <Rss className="size-4" />
            </span>
          )}
          <span className="label">Feed</span>
        </button>
      </Hint>
      <button className={cn("side-item side-main", !(skill || home || feed || none) && "on", drop === "" && "drop-on", BUTTON, row(!(skill || home || feed || none), within, drop === ""))} data-drop-skill="" aria-pressed={!skill && !home && !feed && !none} onClick={() => onOpen(null)}>
        {marked && (
          <span className="mark" aria-hidden="true">
            <Layers className="size-4" />
          </span>
        )}
        <span className="label">All sources</span>
      </button>
      {(loose || none) && (
        <button className={cn("side-item side-main", none && "on", BUTTON, row(none, within))} aria-pressed={none} onClick={onNoSkill}>
          {marked && (
            <span className="mark" aria-hidden="true">
              <FileText className="size-4" />
            </span>
          )}
          <span className="label">No skill</span>
        </button>
      )}
      <DndContext sensors={sensors} collisionDetection={collide} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={onDragCancel}>
        <SortableContext items={shown.map((g) => groupId(g.collection))} strategy={verticalListSortingStrategy}>
          {shown.map((g) => (
            <Fragment key={g.collection}>
            <Section
              group={g}
              bare={bare(g)}
              open={isOpen(g)}
              target={active !== null && !isGroup(active) && groupOf(shown, active) === shown.indexOf(g) && groupOf(groups, active) !== groups.findIndex((x) => x.collection === g.collection)}
              renaming={renaming === g.collection && !!g.collection}
              draft={renaming === g.collection ? renameDraft : null}
              menu={g === freshGroup ? [] : groupMenu(g)}
              onToggle={() => toggle(g.name)}
              onAdd={() => setAdding(g.collection)}
              taken={(name) => isOther(name) || groups.some((x) => x !== g && !!x.collection && x.collection.toLowerCase() === name.toLowerCase())}
              onRename={(name) => rename(g, name)}
              onCancelRename={() => (setRenaming(null), setRenameDraft(null))}
            >
              <SortableContext items={g.skills.map((s) => s.id)} strategy={verticalListSortingStrategy}>
                {isOpen(g) &&
                  g.skills.map((s) => (
                    <SkillRow key={s.id} s={s} on={skill === s.id} within={within} drop={drop === s.id} marked={marked} onOpen={onOpen} menu={menu(s)} />
                  ))}
              </SortableContext>
              {adding === g.collection && (
                <NewSkill
                  skills={skills}
                  collection={g.collection}
                  marked={marked}
                  onDone={(s) => {
                    setAdding(null);
                    setFresh(null);
                    if (s) onCreated(s);
                  }}
                  onLanded={(s) => onCreated(s, false)}
                  onFailed={(why) => onError?.(why)}
                />
              )}
            </Section>
            </Fragment>
          ))}
          {naming && namingField}
        </SortableContext>
        {archived.length > 0 && (
          <div role="group" aria-label="Archived" className="side-section side-archived">
            <div className="side-head">
              <button className={GROUP_LABEL} aria-expanded={archivedOpen} onClick={() => setArchivedOpen((o) => (save(ARCHIVED_OPEN, o ? "" : "1"), !o))}>
                <span className="side-label-text">Archived</span>
                <ChevronRight className="caret size-3.5" aria-hidden="true" />
              </button>
            </div>
            {archivedOpen && archived.map((s) => <ArchivedRow key={s.id} s={s} on={skill === s.id} within={within} drop={drop === s.id} marked={marked} onOpen={onOpen} menu={menu(s)} />)}
          </div>
        )}
        {createPortal(
          <DragOverlay dropAnimation={SETTLE}>
            {lifted && "skills" in lifted ? (
              <div className="side-lifted ui border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-lg">
                <div className="side-head">
                  <span className={GROUP_LABEL}><span className="side-label-text">{lifted.name}</span></span>
                </div>
                {isOpen(lifted) &&
                  lifted.skills.map((s) => <SkillFace key={s.id} s={s} marked={marked} />)}
              </div>
            ) : lifted ? (
              <div className="side-item on side-lifted ui border border-sidebar-border bg-sidebar-accent text-sidebar-accent-foreground shadow-lg" data-color={lifted.color}>
                <SkillFace s={lifted} marked={marked} />
              </div>
            ) : null}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>
    </nav>
    </WithMenu>
  );
}

/** A sidebar section: a collection, or the skills in none. The whole section drags by its header to
 *  reorder collections; while a skill from elsewhere hovers it, it lights up (Notion). */
function Section({ group, bare, open, target, renaming, draft, menu, onToggle, onAdd, taken, onRename, onCancelRename, children }: {
  group: Group;
  /** No header: the skills in no collection, when there are collections under them. */
  bare: boolean;
  open: boolean;
  target: boolean;
  renaming: boolean;
  /** What a refused rename had typed, to try again. */
  draft?: string | null;
  menu: MenuAction[];
  onToggle: () => void;
  onAdd: () => void;
  /** Another collection already has this name. */
  taken: (name: string) => boolean;
  onRename: (name: string) => void;
  onCancelRename: () => void;
  children: ReactNode;
}) {
  // A rename field that closes (saved, kept, refused and opened again, or Esc) leaves focus on the collection's name,
  // not on <body>, wherever it was opened from (Codex UX sweep 5).
  const head = useRef<HTMLButtonElement>(null);
  const wasRenaming = useRef(renaming);
  useEffect(() => {
    if (wasRenaming.current && !renaming) setTimeout(() => (!document.activeElement || document.activeElement === document.body) && head.current?.focus({ preventScroll: true }));
    wasRenaming.current = renaming;
  }, [renaming]);
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: groupId(group.collection),
    disabled: { draggable: !group.collection, droppable: false },
  });
  // The header holds buttons, so it is no control itself: the group with no collection can't be dragged,
  // and dnd-kit's aria-disabled on it would read its New skill and toggle as dimmed.
  const { role: _role, tabIndex: _tab, "aria-disabled": _off, ...drag } = attributes;
  const a11y = group.collection ? drag : {};
  const label = group.collection ? `New skill in ${group.name}` : "New skill";
  return (
    <div
      ref={setNodeRef}
      role="group"
      aria-label={group.name}
      className={`side-section${bare ? " bare" : ""}${target ? " drop-on" : ""}${isDragging ? " slot" : ""}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      {!bare && <WithMenu actions={menu}>
        <div className="side-head" ref={setActivatorNodeRef} {...a11y} {...listeners}>
          {renaming ? (
            <RenameField value={group.collection} initial={draft ?? undefined} taken={taken} onSave={onRename} onCancel={onCancelRename} />
          ) : (
            <button ref={head} className={GROUP_LABEL} aria-expanded={open} onClick={onToggle}>
              <span className="side-label-text">{group.name}</span>
              <ChevronRight className="caret size-3.5" aria-hidden="true" />
            </button>
          )}
          {!renaming && (
            <span className="side-head-tools" data-no-drag>
              {group.collection && <MoreButton className={cn("side-tool", ACTION)} label={`Actions for ${group.name}`} actions={menu} />}
              <Hint text={label}>
                <button className={cn("side-tool", ACTION)} aria-label={label} onClick={onAdd}>
                  <Plus aria-hidden="true" />
                </button>
              </Hint>
            </span>
          )}
        </div>
      </WithMenu>}
      {children}
    </div>
  );
}

/** A collection's name, edited in place like a Finder folder: Enter or clicking away saves, Esc keeps the old one. */
/** A collection's name field. A name another collection has is refused in place, as Finder refuses
 *  a folder name that is taken: the field stays open and says so (Tyler, 2026-11-07). */
function RenameField({ value, initial, label = "Collection name", placeholder, taken, blurSaves = true, onSave, onCancel }: { value: string; /** What it opens with, when not the name (a refused rename's words). */ initial?: string; label?: string; placeholder?: string; taken?: (v: string) => boolean; blurSaves?: boolean; onSave: (v: string) => void; onCancel: () => void }) {
  const [v, setV] = useState(initial ?? value);
  const [refused, setRefused] = useState<string | null>(null);
  return (
    <>
    <input
      autoFocus
      className="side-input side-rename h-7 rounded-md border border-input bg-background px-2 text-xs font-medium"
      aria-label={label}
      placeholder={placeholder}
      value={v}
      autoComplete="off"
      onFocus={(e) => e.currentTarget.select()}
      aria-invalid={refused ? true : undefined}
      onChange={(e) => (setV(e.target.value), setRefused(null))}
      // Clicking away saves it (Finder); empty or unchanged keeps the old, a taken name stays open and says so.
      onBlur={() => {
        if (!document.hasFocus()) return;
        const name = v.trim().replace(/\s+/g, " ");
        if (!name || name === value || !blurSaves) onCancel();
        else if (taken?.(name)) setRefused(name);
        else onSave(v);
      }}
      data-no-drag
      onKeyDown={(e) => {
        keepKeysIn(e); // ⌘Z still reaches the app history
        if (e.key === "Enter") {
          e.preventDefault();
          const name = v.trim().replace(/\s+/g, " ");
          if (taken?.(name)) setRefused(name);
          else onSave(v);
        } else if (e.key === "Escape") {
          e.preventDefault();
          onCancel();
        }
      }}
    />
    {refused && (
      <span className="side-taken ui rounded-md border bg-popover text-popover-foreground shadow-md" role="alert">
        “{refused}” is taken
      </span>
    )}
    </>
  );
}

/** The sidebar's items, one per row (Search, Home, Feed, All sources, a collection's name, a skill), and the tools at a row's right (⋯, +). */
const ITEMS = "button.side-main, button.side-label";
const TOOLS = ".side-tool, .side-more";
/** One Tab stop for the whole sidebar (VS Code's tree, Finder's sidebar): the view shown, or the item last
 *  focused, keeps tabindex 0 and the rest -1, so Tab goes on to the content. ↑↓ (and Home, End) move
 *  between items, → reaches the row's own ⋯ and + tools, ← comes back; on a collection's name → and ← open
 *  and close it, and ← on a skill goes up to its collection (a tree's keys). Fields (a new name) keep their keys. */
const LABEL = "button.side-label";
function useRoving(nav: RefObject<HTMLElement | null>) {
  const last = useRef<HTMLElement | null>(null);
  const apply = () => {
    const el = nav.current;
    if (!el) return;
    const stops = [...el.querySelectorAll<HTMLElement>(`${ITEMS}, ${TOOLS}`)];
    const kept = last.current && stops.includes(last.current) ? last.current : null;
    const current = kept ?? stops.find((s) => s.getAttribute("aria-pressed") === "true") ?? stops.find((s) => s.matches(ITEMS)) ?? null;
    for (const s of stops) s.tabIndex = s === current ? 0 : -1;
  };
  // After every render: new skills and reopened groups come with tabindex -1.
  useEffect(apply);
  // A collection renamed, or its rename undone, is drawn again under its new name (its key is its name): the item
  // that had focus is gone with focus on <body>, so the one drawn in its place takes it.
  // "In its place" is counted among its own kind, collection names or rows, and stops at the last one: a
  // deleted collection's skills join the ungrouped ones above it, which would shift a count over both.
  const held = useRef<{ el: HTMLElement; at: number } | null>(null);
  const kind = (el: HTMLElement) => [...nav.current!.querySelectorAll<HTMLElement>(ITEMS)].filter((x) => x.matches(LABEL) === el.matches(LABEL));
  useLayoutEffect(() => {
    const h = held.current;
    if (!h || h.el.isConnected || (document.activeElement && document.activeElement !== document.body)) return;
    held.current = null;
    const kin = nav.current ? kind(h.el) : [];
    const now = kin[Math.min(h.at, kin.length - 1)];
    if (now) focusQuietly(now);
  });
  // Only while focus is still there: a press or focus anywhere outside the sidebar lets it go.
  useEffect(() => {
    const away = (e: Event) => void (nav.current?.contains(e.target as Node) || (held.current = null));
    addEventListener("pointerdown", away, true);
    addEventListener("focusin", away, true);
    return () => (removeEventListener("pointerdown", away, true), removeEventListener("focusin", away, true));
  }, [nav]);
  const onFocus = (e: FocusEvent<HTMLElement>) => {
    const t = e.target as HTMLElement;
    held.current = t.matches(ITEMS) ? { el: t, at: kind(t).indexOf(t) } : null;
    if (!t.matches(`${ITEMS}, ${TOOLS}`)) return;
    // The stop is the row's item, so ⇧Tab back from the content lands on it, not on a hover-only ⋯.
    last.current = t.matches(ITEMS) ? t : t.closest(".side-item, .side-head")?.querySelector<HTMLElement>(ITEMS) ?? t;
    apply();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const t = e.target as HTMLElement;
    if (e.metaKey || e.altKey || e.ctrlKey || !t.matches(`${ITEMS}, ${TOOLS}`)) return;
    const shown = (s: HTMLElement) => s.getClientRects().length > 0;
    const items = [...nav.current!.querySelectorAll<HTMLElement>(ITEMS)].filter(shown);
    const row = t.closest<HTMLElement>(".side-item, .side-head");
    const item = t.matches(ITEMS) ? t : row?.querySelector<HTMLElement>(ITEMS) ?? t;
    const tools = row ? [...row.querySelectorAll<HTMLElement>(TOOLS)] : [];
    const step = (d: number) => items[Math.max(0, Math.min(items.length - 1, items.indexOf(item) + d))];
    let to: HTMLElement | undefined;
    if (e.key === "ArrowDown") to = step(1);
    else if (e.key === "ArrowUp") to = step(-1);
    else if (e.key === "Home") to = items[0];
    else if (e.key === "End") to = items[items.length - 1];
    else if (e.key === "ArrowRight" && t === item && t.getAttribute("aria-expanded") === "false") return t.click(); // a closed collection opens (a tree's →)
    else if (e.key === "ArrowRight") to = tools[t === item ? 0 : tools.indexOf(t) + 1];
    else if (e.key === "ArrowLeft" && t === item && t.getAttribute("aria-expanded") === "true") return t.click(); // an open one closes
    else if (e.key === "ArrowLeft" && t === item) to = t.closest(".side-section")?.querySelector<HTMLElement>("button.side-label") ?? undefined; // a skill: to its collection
    else if (e.key === "ArrowLeft") to = tools[tools.indexOf(t) - 1] ?? item;
    else return;
    e.preventDefault();
    to?.focus();
  };
  return { onFocus, onKeyDown };
}

/** A skill's icon (when the sidebar shows them) and name, as its row and its lifted drag picture draw them. */
function SkillLabel({ s, marked }: { s: Skill; marked: boolean }) {
  return (
    <>
      {marked && (
        <span className="mark" aria-hidden="true">
          <SkillIcon icon={s.icon} color={s.color} dot />
        </span>
      )}
      <span className="label">{s.name}</span>
    </>
  );
}

function SkillFace({ s, marked }: { s: Skill; marked: boolean }) {
  return (
    <span className={cn("side-main", BUTTON)}>
      <SkillLabel s={s} marked={marked} />
    </span>
  );
}

/** One skill: a click opens its page; a drag (past 4 px) lifts it, leaving a slot where it will land. */
function SkillRow({ s, on, within, drop, marked, onOpen, menu }: {
  s: Skill;
  on: boolean;
  within: boolean;
  drop: boolean;
  marked: boolean;
  onOpen: (id: string) => void;
  menu: MenuAction[];
}) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id: s.id });
  return (
    <WithMenu actions={menu}>
      <div
        ref={setNodeRef}
        className={cn("side-item", on && "on", drop && "drop-on", isDragging && "slot", row(on, within, drop || isDragging))}
        data-drop-skill={s.id}
        data-color={s.color}
        style={{ transform: CSS.Translate.toString(transform), transition }}
      >
        <button className={cn("side-main", BUTTON)} aria-pressed={on} {...listeners} onClick={() => onOpen(s.id)}>
          <SkillLabel s={s} marked={marked} />
        </button>
        <MoreButton className={cn("side-more top-1.5 right-1", ACTION)} label={`Actions for ${s.name}`} actions={menu} hint={SKILL_MORE_HINT} hoverOnly />
      </div>
    </WithMenu>
  );
}

/** The sidebar is one Tab stop, so its ⋯ is reached by → from the skill; nothing else says so (F1209). */
const SKILL_MORE_HINT = <>More actions<Kbd>→</Kbd></>;

/** An archived skill in the folded Archived group (D173): opens and has its menu like any skill, and
 *  takes a dropped source (which brings it back), but doesn't drag: Bring back puts it in its place. */
function ArchivedRow({ s, on, within, drop, marked, onOpen, menu }: { s: Skill; on: boolean; within: boolean; drop: boolean; marked: boolean; onOpen: (id: string) => void; menu: MenuAction[] }) {
  return (
    <WithMenu actions={menu}>
      <div className={cn("side-item", on && "on", drop && "drop-on", row(on, within, drop))} data-drop-skill={s.id} data-color={s.color}>
        <button className={cn("side-main", BUTTON)} aria-pressed={on} onClick={() => onOpen(s.id)}>
          <SkillLabel s={s} marked={marked} />
        </button>
        <MoreButton className={cn("side-more top-1.5 right-1", ACTION)} label={`Actions for ${s.name}`} actions={menu} hint={SKILL_MORE_HINT} hoverOnly />
      </div>
    </WithMenu>
  );
}

/** Names a new skill in place, like a new page in Notion's sidebar: Enter creates it through
 *  `ore skills add`, as clicking away with a name does (D211); Esc or an empty name drops it. */
function NewSkill({ skills, collection, marked, onDone, onLanded, onFailed }: { skills: Skill[]; collection: string; marked: boolean; onDone: (s: Skill | null) => void; /** Made after he left with Esc while it was saving: it joins the list, its page unopened, and the field he may have opened since stays. */ onLanded: (s: Skill) => void; /** That save refused: said in a toast, since its field is gone. */ onFailed: (why: string) => void }) {
  // What opened it, read before its field takes focus: Esc gives focus back there.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** He pressed Esc while it was saving (Codex UX sweep 5). */
  const left = useRef(false);

  const create = async () => {
    if (!name.trim() || busy) return;
    // A name he has is refused in place, as a taken collection name is, before the CLI's own refusal.
    const n = name.trim().replace(/\s+/g, " ").toLowerCase();
    const other = skills.find((s) => s.name.toLowerCase() === n);
    if (other) return setError(`“${other.name}” is taken`);
    setBusy(true);
    try {
      const made = await ore<Skill>("skills", "add", opt("name", name), opt("collection", collection));
      if (left.current) onLanded(made);
      else onDone(made);
    } catch (e) {
      if (left.current) return onFailed(errorText(e));
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <div className="side-new">
      <div className="side-item on bg-sidebar-accent shadow-none ring-1 ring-sidebar-ring">
        <span className={cn("side-main", BUTTON)}>
          {marked && (
            <span className="mark" aria-hidden="true">
              <SkillIcon dot />
            </span>
          )}
          <input
            autoFocus
            className="side-input text-sm placeholder:text-muted-foreground"
            aria-label="New skill name"
            placeholder="Skill name"
            value={name}
            readOnly={busy}
            autoComplete="off"
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            onBlur={() => !busy && document.hasFocus() && (name.trim() ? void create() : onDone(null))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void create();
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                // The + shows only on hover, so from it (or when what opened it is gone) focus goes to the collection's name.
                const head = e.currentTarget.closest(".side-section")?.querySelector<HTMLElement>(".side-label");
                const back = opener?.isConnected && opener !== document.body && !opener.closest(".side-head-tools") ? opener : head;
                // Already being made, it can't be called back: it lands in the list (with its Undo), its page unopened.
                if (busy) left.current = true;
                onDone(null);
                // Only if focus has nowhere else to go: a ⌘K pressed in the same instant keeps its field.
                setTimeout(() => {
                  const active = document.activeElement;
                  if (active && active !== document.body) return;
                  (back?.isConnected ? back : document.querySelector<HTMLElement>(".sidebar .side-label"))?.focus({ preventScroll: true });
                });
              }
            }}
          />
        </span>
      </div>
      <div className={cn("side-new-foot px-2 text-xs text-muted-foreground", error && "err text-destructive")}>{error ?? (busy ? "Saving…" : "↵ to add · Esc to cancel")}</div>
    </div>
  );
}

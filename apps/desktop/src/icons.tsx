import type { JSX, ReactNode, SVGProps } from "react";

/* The app's icons, all MingCute's (Apache-2.0), drawn from line-icons.ts: line for a control, solid for what a thing is
   (a highlight's type, a section, a radio channel; D466). Line icons keep the names of the Phosphor icons
   they first replaced, so call sites keep theirs. A missing icon is a row in scripts/line-icons.ts. */
type IconProps = Omit<SVGProps<SVGSVGElement>, "ref" | "children"> & { size?: number; weight?: string };
export type Icon = (props: IconProps) => JSX.Element;

import { LINE, SOLID } from "./line-icons";

/** The size an icon draws at: a quarter over what is asked, in two steps (D171). */
export const iconSize = (size: number) => (size >= 24 ? 40 : 20);

/** One icon: its 24 grid in a 26 frame, so in a 20px box its ink stands about 15px, a label's capitals and a half. */
function draw(ink: ReactNode): Icon {
  return ({ size = 16, weight: _weight, ...rest }) => {
    const px = iconSize(size);
    return (
      // A picture beside words or in a named button: hidden from VoiceOver unless it is given a name (Codex sweep 3, a11y).
      <svg width={px} height={px} viewBox="-1 -1 26 26" fill="currentColor" data-icon="" aria-hidden={rest["aria-label"] ? undefined : true} {...rest}>
        {ink}
      </svg>
    );
  };
}
const line = (name: string) => draw(<path d={LINE[name]} fillRule="evenodd" />);
const solid = (name: string) => draw(<path d={SOLID[name]} fillRule="evenodd" />);

// What a thing is, in its own colour: the highlight types, the sections and tabs named after them.
export const KeepIcon = solid("Keep");
/** Key point (D118, D229): a cut gem, the ore worth keeping, which review cuts into one of his gems. */
export const KeyPointIcon = solid("KeyPoint");
/** A key point not marked yet: the same gem, hollow. */
export const KeyPointOff = line("KeyPoint");
export const AskIcon = solid("Ask");
/** Try it (D127): a flask, the experiment he runs on his own work. */
export const TryIcon = solid("Try");
export const NoteIcon = solid("Note");
export const ReadIcon = solid("Read");
/** Original: the source's own page. */
export const PageIcon = solid("Page");
export const CollectedIcon = solid("Collected");

export const Archive = line("Archive");

export const ArrowClockwise = line("ArrowClockwise");

export const ArrowCounterClockwise = line("ArrowCounterClockwise");
export const Redo = line("Redo");

export const ArrowDown = line("ArrowDown");

export const ArrowLeft = line("ArrowLeft");

export const ArrowRight = line("ArrowRight");

export const ArrowSquareOut = line("ArrowSquareOut");

export const ArrowUp = line("ArrowUp");

export const Article = line("Article");

export const Book = line("Book");

export const BookOpen = line("BookOpen");

export const BookOpenText = line("BookOpenText");

export const Camera = line("Camera");

export const CaretDown = line("CaretDown");

export const CaretLeft = line("CaretLeft");

export const CaretRight = line("CaretRight");
export const CaretsRight = line("CaretsRight");
export const At = line("At");

export const CaretUp = line("CaretUp");

export const CaretUpDown = line("CaretUpDown");

export const ChatCircleDots = line("ChatCircleDots");

export const Check = line("Check");

/** A menu's tick: the check at a 13px label's size, ten dots wide where Check is fourteen, so it stands
    about as tall as the label's capitals (Linear's and macOS's menus) instead of over them. */
export const Tick = line("Tick");

export const Circle = line("Circle");

/** Half done: Circle with its left half filled. */
export const CircleHalf = draw(<><path d={LINE.Circle} fillRule="evenodd" /><path d="M12 3a9 9 0 0 0 0 18z" /></>);

export const Compass = line("Compass");

// MingCute's time_fill: a clock, as Gmail's Snooze, for Later (D192).
export const Clock = line("Clock");

export const Collapse = line("Collapse");

export const Copy = line("Copy");

export const CornersOut = line("CornersOut");

export const CursorClick = line("CursorClick");

export const Diamond = line("Diamond");

export const DotsSix = line("DotsSix");

export const DotsThree = line("DotsThree");

export const Eraser = line("Eraser");
export const Highlighter = line("Highlighter");

export const Expand = line("Expand");

export const Eye = line("Eye");

export const Signpost = line("Signpost");

export const EyeSlash = line("EyeSlash");

export const FilePdf = line("FilePdf");

export const FileText = line("FileText");

export const FileX = line("FileX");

export const GearSix = line("GearSix");

export const Globe = line("Globe");

export const GraduationCap = line("GraduationCap");

export const Hand = line("Hand");

export const Headphones = line("Headphones");

export const House = line("House");

export const Image = line("Image");

export const Keyboard = line("Keyboard");

/** D173: a skill's importance as Linear's priority bars: as many lit as its level, the rest faint. */
const bars = (lit: number) =>
  draw([[3, 8], [10, 13], [17, 18]].map(([x, h], i) => <rect key={x} x={x} y={21 - h!} width={4.5} height={h} rx={1.5} opacity={i < lit ? undefined : 0.3} />));
export const ImportanceFocus = bars(3);
export const ImportanceNormal = bars(2);
export const ImportanceLight = bars(1);

export const LineSegment = line("LineSegment");

export const LinkSimple = line("LinkSimple");

export const LockSimple = line("LockSimple");

export const LockSimpleOpen = line("LockSimpleOpen");

export const MagnifyingGlass = line("MagnifyingGlass");

export const Minus = line("Minus");

export const NotePencil = line("NotePencil");

export const Paperclip = line("Paperclip");

export const Pause = line("Pause");

export const PencilSimple = line("PencilSimple");

export const Play = line("Play");
export const SpeakerLow = line("SpeakerLow");

export const PlayCircle = line("PlayCircle");

export const Plus = line("Plus");

export const Question = line("Question");

export const Quotes = line("Quotes");

export const Rss = line("Rss");

export const Scroll = line("Scroll");

export const Shuffle = line("Shuffle");

export const SidebarSimple = line("SidebarSimple");

export const SidebarRight = line("SidebarRight");

export const Sparkle = line("Sparkle");

/** Stop a reply being written (MingCute stop_fill: a small rounded square). */
export const Stop = line("Stop");

export const Square = line("Square");

export const Stack = line("Stack");

export const Subtitles = line("Subtitles");

export const Table = line("Table");

export const Pickaxe = line("Pickaxe");
export const Target = line("Target");

export const TextAlignLeft = line("TextAlignLeft");

export const Palette = line("Palette");
export const TextT = line("TextT");

export const ThumbsDown = line("ThumbsDown");

export const Trash = line("Trash");

export const TreeStructure = line("TreeStructure");

export const X = line("X");

/** The × on a filter tag: X at half its span, so it sits inside a 20px tag (D288). */
export const XSmall = line("XSmall");

export const YoutubeLogo = line("YoutubeLogo");

export const Pin = line("Pin");

export const Folder = line("Folder");

export const Scissors = line("Scissors");

export const User = line("User");

export const Path = line("Path");

// Turn into (the note's block types, Notion's menu).
export const Heading1 = line("Heading1");

export const Heading2 = line("Heading2");

export const Heading3 = line("Heading3");

export const ListBullets = line("ListBullets");

export const ListNumbers = line("ListNumbers");

export const CheckSquare = line("CheckSquare");

export const Code = line("Code");

export const Callout = line("Callout");

/** An equation (a sigma) and a date (a calendar page), for the note's / menu. */
export const Sigma = line("Sigma");
export const CalendarBlank = line("CalendarBlank");

export const Volume = line("Volume");

/** The ambience radio: a set with its aerial up, a speaker and a dial. Ours, drawn on the same 24 grid. */
export const RadioIcon = draw(<path d="M18.9 2.1a1 1 0 0 1-.55 1.3L12.2 6H18a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9c0-1.4.95-2.57 2.25-2.9L17.6 1.55a1 1 0 0 1 1.3.55M9 10a4 4 0 1 0 0 8 4 4 0 0 0 0-8m0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4m7-1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3m-1 5a1 1 0 1 0 0 2h2a1 1 0 1 0 0-2z" fillRule="evenodd" />);

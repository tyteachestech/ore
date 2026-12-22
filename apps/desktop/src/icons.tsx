import type { JSX, SVGProps } from "react";

/* UI icons (D105, amended 2026-11-07 and 2026-11-08): MingCute's filled icons (Apache-2.0, github.com/Richard9394/MingCute)
   redrawn on a 16-pixel grid, so they keep MingCute's weight and roundness but read as 8-bit. Each was converted from the
   fill SVG and then cleaned by hand; edit a sprite here, a row per line, `#` for a pixel. They keep the names of the
   Phosphor icons they first replaced, so call sites keep theirs. Since 2026-11-08 (Tyler's pick E of six sets) each pixel
   draws as a round dot, as Nothing's glyphs do, and the sprite is a quarter bigger than asked: 20px for 16 (40px at 24
   and up), so its ink stands about one and a half times a label's capitals (D171, after 24px read too big). The dot is
   0.38 of a cell (D170), small enough that the gaps stay even at 20px, and each drawing is centred by its ink
   (dots.ts). There is no fill weight: a selected icon shows by its row, never a second drawing. */
type IconProps = Omit<SVGProps<SVGSVGElement>, "ref" | "children"> & { size?: number; weight?: string };
export type Icon = (props: IconProps) => JSX.Element;

import { dots } from "./dots";
import { LINE } from "./line-icons";
export { dots };

/** The size a sprite draws at: a quarter over what is asked, in two steps (D171). */
export const spriteSize = (size: number) => (size >= 24 ? 40 : 20);

/** A line icon from MingCute (line-icons.ts) for the app's own controls (D409): crisp at any size, where a
 *  16-grid of dots blurred at 20px. It takes the sprite's box (20px for 16, 40 at 24 and up), so nothing around it
 *  moves, and its ink sits about 15px tall in a 20px box, a label's capitals and a half. */
function line(name: string): Icon {
  const d = LINE[name]!;
  return ({ size = 16, weight: _weight, ...rest }) => {
    const px = spriteSize(size);
    return (
      <svg width={px} height={px} viewBox="-1 -1 26 26" fill="currentColor" data-line="" aria-hidden={rest["aria-label"] ? undefined : true} {...rest}>
        <path d={d} fillRule="evenodd" />
      </svg>
    );
  };
}

function sprite(rows: readonly string[]): Icon {
  const d = dots(rows);
  return ({ size = 16, weight: _weight, ...rest }) => {
    const px = spriteSize(size);
    return (
      // A picture beside words or in a named button: hidden from VoiceOver unless it is given a name (Codex sweep 3, a11y).
      <svg width={px} height={px} viewBox="0 0 16 16" fill="currentColor" data-sprite="" aria-hidden={rest["aria-label"] ? undefined : true} {...rest}>
        <path d={d} />
      </svg>
    );
  };
}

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

export const CaretUp = line("CaretUp");

export const CaretUpDown = line("CaretUpDown");

export const ChatCircleDots = line("ChatCircleDots");

export const Check = line("Check");

/** A menu's tick: the check at a 13px label's size, ten dots wide where Check is fourteen, so it stands
    about as tall as the label's capitals (Linear's and macOS's menus) instead of over them. */
export const Tick = line("Tick");

export const Circle = sprite([
  "................",
  "......####......",
  "....########....",
  "...##########...",
  "..############..",
  "..############..",
  ".##############.",
  ".##############.",
  ".##############.",
  ".##############.",
  "..############..",
  "..############..",
  "...##########...",
  "....########....",
  "......####......",
  "................",
]);

export const CircleHalf = sprite([
  "................",
  "......####......",
  "....####..##....",
  "...#####...##...",
  "..######....##..",
  "..######....##..",
  ".#######.....##.",
  ".#######.....##.",
  ".#######.....##.",
  ".#######.....##.",
  "..######....##..",
  "..######....##..",
  "...#####...##...",
  "....####..##....",
  "......####......",
  "................",
]);

export const Compass = line("Compass");

// MingCute's time_fill: a clock, as Gmail's Snooze, for Later (D192).
export const Clock = line("Clock");

export const Collapse = line("Collapse");

export const Copy = line("Copy");

export const CornersOut = line("CornersOut");

export const CursorClick = line("CursorClick");

export const Diamond = sprite([
  "................",
  ".......##.......",
  "......####......",
  ".....######.....",
  "....########....",
  "...##########...",
  "..############..",
  ".##############.",
  ".##############.",
  "..############..",
  "...##########...",
  "....########....",
  ".....######.....",
  "......####......",
  ".......##.......",
  "................",
]);

export const DotsSix = line("DotsSix");

export const DotsThree = line("DotsThree");

export const Eraser = line("Eraser");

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

/** D173: a skill's importance, Focus (P1): lit bars are its level, dotted ones the levels above it (Linear's priority bars). */
export const ImportanceFocus = sprite([
  "................",
  "................",
  "............###.",
  "............###.",
  "............###.",
  "............###.",
  ".......###..###.",
  ".......###..###.",
  ".......###..###.",
  ".......###..###.",
  "..###..###..###.",
  "..###..###..###.",
  "..###..###..###.",
  "..###..###..###.",
  "................",
  "................",
]);

/** D173: a skill's importance, Normal (P2): lit bars are its level, dotted ones the levels above it (Linear's priority bars). */
export const ImportanceNormal = sprite([
  "................",
  "................",
  "................",
  ".............#..",
  "................",
  ".............#..",
  ".......###......",
  ".......###...#..",
  ".......###......",
  ".......###...#..",
  "..###..###......",
  "..###..###...#..",
  "..###..###......",
  "..###..###...#..",
  "................",
  "................",
]);

/** D173: a skill's importance, Light (P3): lit bars are its level, dotted ones the levels above it (Linear's priority bars). */
export const ImportanceLight = sprite([
  "................",
  "................",
  "................",
  ".............#..",
  "................",
  ".............#..",
  "................",
  "........#....#..",
  "................",
  "........#....#..",
  "..###...........",
  "..###...#....#..",
  "..###...........",
  "..###...#....#..",
  "................",
  "................",
]);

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

export const PlayCircle = line("PlayCircle");

export const Plus = line("Plus");

export const Question = line("Question");

/** A bare question mark, MingCute's question glyph without its circle, for a mark on a row. */
export const QuestionMark = sprite([
  "................",
  "................",
  ".....######.....",
  "....###..###....",
  "....##....##....",
  "..........##....",
  ".........###....",
  "........###.....",
  ".......###......",
  ".......##.......",
  "................",
  ".......##.......",
  ".......##.......",
  "................",
  "................",
  "................",
]);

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

// Turn into (the note's block types, Notion's menu), drawn on the 16 grid after MingCute's heading_1/2/3, list_check,
// list_ordered, checkbox, code and chat boxes, 2026-11-13.
export const Heading1 = sprite([
  "................",
  "................",
  "................",
  ".##...##....##..",
  ".##...##...###..",
  ".##...##..####..",
  ".##...##....##..",
  ".#######....##..",
  ".#######....##..",
  ".##...##....##..",
  ".##...##....##..",
  ".##...##....##..",
  ".##...##..#####.",
  "................",
  "................",
  "................",
]);

export const Heading2 = sprite([
  "................",
  "................",
  "................",
  ".##...##...###..",
  ".##...##..##.##.",
  ".##...##.....##.",
  ".##...##.....##.",
  ".#######....##..",
  ".#######...##...",
  ".##...##..##....",
  ".##...##..##....",
  ".##...##..#####.",
  ".##...##..#####.",
  "................",
  "................",
  "................",
]);

export const Heading3 = sprite([
  "................",
  "................",
  "................",
  ".##...##..####..",
  ".##...##.....##.",
  ".##...##.....##.",
  ".##...##.....##.",
  ".#######...###..",
  ".#######...###..",
  ".##...##.....##.",
  ".##...##.....##.",
  ".##...##.....##.",
  ".##...##..####..",
  "................",
  "................",
  "................",
]);

export const ListBullets = line("ListBullets");

export const ListNumbers = line("ListNumbers");

export const CheckSquare = line("CheckSquare");

export const Code = line("Code");

export const Callout = line("Callout");

/** An equation (a sigma) and a date (a calendar page), for the note's / menu: drawn on the grid by hand in
 *  the set's 2px stroke, since MingCute's own glyphs could not be fetched to redraw from. */
export const Sigma = line("Sigma");
export const CalendarBlank = line("CalendarBlank");

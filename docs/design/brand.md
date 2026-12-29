# Ore

Ore is a calm place to learn anything: read, highlight, answer, remember. It is smooth, simple and bright, in light and dark, and quiet until something worth a moment happens.

This page is the short version, for people and for agents making something in Ore's name (a screen, a deck, a video, a mock). The full spec, with every token and component, is [`DESIGN.md`](../../DESIGN.md); the look's history is [`signature-style.md`](signature-style.md). Where they differ, `DESIGN.md` and the code win.

## Feel

Learning makes people anxious, so Ore is calm first. Then satisfying, and a little playful in a grown-up way: subtle and mature, never loud (D467). Premium here means restraint and precision, never decoration.

## Voice

- Plain words. Say what happened and what to do next.
- Sentence case everywhere. A label is four words at most.
- Never cheer for nothing: no streaks, XP, badges or scores. A reward marks today's real progress and stays on screen as the record.
- Mining lives in nouns and moments (ore, gems, cut, the mole), never in the app's frame.
- What review brings back is an **exercise**. A highlight marked with the gem is a **Key point**.

## Eight rules

1. **One level of boxes.** A section is a label set apart by space. Never a box in a box.
2. **Smooth shapes, drawn flat.** Rings are one arc, gems are flat facets, icons are MingCute. The mole is one silhouette. No gradients, dots or pixels.
3. **Type.** Geist for the interface and its numbers, Charter for a source's own text and nothing else, a mono only for code and keys.
4. **Colour means something.** See the table below. Never a colour for decoration.
5. **One main action per view**, in `paper` (white in dark, ink in light).
6. **Spacing in steps of 2px**, and edges that line up across columns.
7. **Flat.** No glow, grain or gradient on the page, and only what floats has a shadow. Two exceptions: the lamp glows (amber, running now), and a reward glows in its own colour (the day's goal met, a to-do ticked).
8. **Nothing decorative.** Every element is something he needs to see or do to learn.

## Six key moments

Everyday moves are quiet so these can be seen. Each says something true about his learning, takes about a second, and never holds up what he does next.

| Moment | What he sees |
| --- | --- |
| **On the line** | rating an exercise is a place on the days ahead: the day it comes back lifts, and a dot stays there |
| **Look ahead** | a session ends on the day's ring filling, then each exercise landing on the day it returns |
| **Memory line** | a recall lifts the line and what he has built fills in under it; winning a memory back passes the old mark |
| **Cut** | the first real use of an idea: a pebble's points slide out into a gem and the light crosses it once |
| **Ink** | a new highlight is drawn along the words like a pen |
| **Title carries** | the title he clicked travels to the top of its page (Mac) |

## Colour

| Colour | Means | Token |
| --- | --- | --- |
| Neutral greys, `paper` | the interface; `paper` is also the main button and what is selected | `bg`, `text`, `muted`, `faint`, `paper` |
| Gold, blue, purple, green | a highlight, a Key point, a question, a try | `keep-solid`, `card-solid`, `question-solid`, `apply-solid` |
| Eight flat colours, one lightness to a theme | a skill | `c-red` to `c-pink` |
| Green | progress, and a right answer | `c-green` |
| Red | an error, and a wrong answer | `error`, `c-red` |
| Red, orange, green, blue | the four ratings: Again, Hard, Good, Easy | `c-red`, `c-orange`, `c-green`, `c-blue` |
| Orange | a match Find has found | `c-orange` |
| Amber | running right now (the lamp) | `lamp` |
| Rim gold | a memory won back | `seam` |

## Type

| Face | For |
| --- | --- |
| Geist | the interface, 13px |
| Geist, 600 | a screen's one hero number (the figure it is there to show), 40px |
| OpenTUI Mono | code, keys and paths |
| Charter | a source's text, 17px |
| System font | his own notes |

## Motion

Two moods. Everyday moves are quick and calm (100 to 300ms, ease-out, no bounce). A few moments celebrate real progress and may take 600ms and a spring. Keys and anything done a hundred times a day don't move at all. Reduce Motion stills everything.

Two motions have names:

| Name | Says | How | Where |
| --- | --- | --- | --- |
| **The lamp** | this is running right now | amber, brightening in place with the real signal; grey and still when off | the radio playing, Listen reading aloud, the mole's helmet while the tutor writes |
| **The spring** | a moment | 600ms with a little overshoot | a Key point landing, a ticked question, the mole |

## The mole

The Tutor is an old miner with a crooked helmet. The eyes and curled moustache are cut out of one silhouette at every size. His eyes move first, then his brim follows. A nearby mouse can catch his eye. The lamp comes on while he works. A reply gets a smile, a miss gets a gentle nod, and then he rests.

## Sound

Every sound has a visual twin. The ambience radio (Cave, Rain, Lamp, Deep mine, Focus) is off until asked for.

## The mark

The app icon is a pickaxe in white-to-grey halftone dots on the dark tile. Where the name is written it is a plain "Ore" in Geist beside the icon: there is no wordmark.

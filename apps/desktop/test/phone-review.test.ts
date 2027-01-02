import { expect, test } from "bun:test";

// Exercise the real screen stack and its callbacks without starting a second Review or mounting a Reader.
const phone = await Bun.file(new URL("../src/phone/PhoneApp.tsx", import.meta.url)).text();
const stack = phone.slice(phone.indexOf("const endReview = "), phone.indexOf("/** Sources as its filters"));
const back = phone.slice(phone.indexOf("const backFromSource = "), phone.indexOf("// What the share"));
const ts = new Bun.Transpiler({ loader: "tsx", tsconfig: { compilerOptions: { jsx: "react" } } });
function app(origin: string | null, saved = Promise.resolve(), backToSourceNote = { current: null as { source: string; skill: string } | null }, skill: string | null = null) {
  const wasReviewing = { current: false };
  let reads = 0;
  let reviewing = { pick: ["s"], short: true, run: 3 };
  let openId = origin;
  const backTo = { current: [] as string[] };
  const noop = () => {};
  const env = {
    useRef: () => wasReviewing, useEffect: (effect: () => void) => effect(),
    store: { landed: (keys: string[]) => { expect(keys).toEqual(["reviews"]); return saved; } },
    wakeOpenScreens: () => reads++,
    setReviewing: (value: typeof reviewing) => reviewing = value,
    open: (id: string) => openId = id, setOpenId: (id: string | null) => openId = id,
    backTo, backToSourceNote, skill, linkedNow: { current: false }, searched: { current: null }, confirmed: true, skills: [], items: [], archived: [],
    setSearching: noop, setSide: noop, setNoting: noop, setJumpTo: noop, setReviewOver: noop,
    notify: noop, planReminders: noop, setTick: noop, setFinishing: noop, setRecorded: noop,
    noting: false, side: "note", finishing: false, jumpTo: undefined, actions: {}, targets: [], openLink: noop, addLink: noop,
  };
  const render = new Function(...Object.keys(env), "reviewing", "openId", ts.transformSync(`
    const Screen = "Screen", Back = "Back", Reader = "Reader", Boundary = "Boundary", Review = "Review";
    const readerOpen = !!openId, views = {};
    const React = { createElement(name, props) { views[name] = props; return props; } };
    ${back}
    ${stack}
    return views;
  `));
  return { draw: () => render(...Object.values(env), reviewing, openId), backTo, reads: () => reads };
}

test("Open in source pauses the same phone Review through linked sources and Back restores its launch destination", () => {
  for (const origin of [null, "original"]) {
    const { draw, backTo } = app(origin);
    const start = draw();
    expect(start.Reader).toBeUndefined();
    start.Review.onOpenSource("passage");
    const reading = draw();
    expect(reading.Reader.id).toBe("passage");
    expect(reading.Review).toMatchObject({ key: 3, paused: true });
    backTo.current.push("linked");
    reading.Reader.onBack();
    expect(draw().Review.paused).toBe(true);
    draw().Screen.onBack(); // edge swipe
    const resumed = draw();
    expect(resumed.Reader).toBeUndefined();
    expect(resumed.Review).toMatchObject({ key: 3, paused: false, short: true, pick: ["s"] });
    resumed.Review.onClose();
    expect(draw().Reader?.id ?? null).toBe(origin);
  }
});

test("the phone refreshes an open skill after a swipe and its pending rating, and after Undo or Redo", async () => {
  const saved = Promise.withResolvers<void>();
  const { draw, reads } = app(null, saved.promise);
  draw().Review.onOpenSource("passage");
  draw().Reader.onBack();
  draw().Review.onClose({ pick: ["s"] }); // Keep going
  const session = draw();
  expect(reads()).toBe(0);
  session.Screen.onBack();
  draw();
  expect(reads()).toBe(0);
  saved.resolve();
  await saved.promise;
  expect(reads()).toBe(1);
  session.Review.onLogged();
  expect(reads()).toBe(2);
});

test("a skill linked from the passage's note keeps Review paused until Back", () => {
  const paused = stack.slice(stack.indexOf("const linkedSkill = "), stack.indexOf("const review = "));
  const check = new Function("openId", "readerOpen", "skill", "backToSourceNote", ts.transformSync(`
    const reviewing = { paused: { before: null } }, linkedNow = {};
    ${paused}
    return paused;
  `));
  const link = { current: { source: "passage", skill: "learning" } };
  expect(check(null, false, "learning", link)).toBe(true);
  expect(check("passage", true, null, { current: null })).toBe(true);
  expect(check(null, false, "other", link)).toBe(false);
});

test("a source opened from a linked skill goes back to that skill, with Review still paused under it", () => {
  const { draw } = app(null, undefined, { current: { source: "passage", skill: "learning" } }, "learning");
  draw().Review.onOpenSource("other");
  expect(draw().Reader.id).toBe("other");
  draw().Reader.onBack();
  expect(draw().Reader).toBeUndefined();
  expect(draw().Review.paused).toBe(true);
});

test("a link from one skill to the next, or a source opened there, keeps the way back to Review's passage; a new review is its own session", () => {
  const bit = (from: string, to: string) => phone.slice(phone.indexOf(from), phone.indexOf(to, phone.indexOf(from)));
  const run = new Function("linked", ts.transformSync(`
    const backToSourceNote = { current: { source: "passage", skill: "b" } }, linkedNow = { current: linked }, backTo = { current: [] }, searched = {}, subOf = {}, pendingLink = {}, skillNotes = { current: [] }, skill = "b", skillSub = null, directPlan = false, skillsKnown = true, skillError = null, skills = [{ id: "b" }, { id: "c" }];
    const nothing = () => {}, setStartKnown = nothing, setJumpTo = nothing, setFinishing = nothing, setNoting = nothing, setOpenId = nothing, setSide = nothing,
      setSkill = nothing, setDirectPlan = nothing, setSkillSub = nothing, requestAnimationFrame = nothing, noting = false, openId = null;
    let reviewing = { run: 4, paused: {} };
    const setReviewing = (f) => reviewing = f(reviewing);
    ${bit("const open = (id", "\n  };\n")}
  };
    ${bit("const openLink = ", "\n  };\n")}
  };
    ${bit("const startReview = ", "\n")}
    openLink({ kind: "skill", id: "c" });
    const link = backToSourceNote.current;
    open("source");
    const source = backToSourceNote.current;
    startReview({ pick: ["c"] });
    return { link, source, reviewing };
  `));
  const way = { source: "passage", skill: "c" };
  expect(run(true)).toEqual({ link: way, source: way, reviewing: { pick: ["c"], run: 5 } });
  expect(run(false)).toMatchObject({ link: null, source: null });
});

test("relaunch on a passage restores the pause, its exercise and the source underneath Review", () => {
  const save = phone.slice(phone.indexOf("localStorage.setItem(PLACE"), phone.indexOf("} catch", phone.indexOf("localStorage.setItem(PLACE")));
  const load = phone.slice(phone.indexOf("const [reviewing, setReviewing]"), phone.indexOf("const [reviewOver"));
  const way = phone.slice(phone.indexOf("const backToSourceNote = "), phone.indexOf("const linkedNow = "));
  const reopen = new Function("previous", "openId", "skill", "back", ts.transformSync(`
    const tab = "today", skillSub = null, course = null, settings = false;
    const previews = {current:new Map()}, items = [], recorded = false, noting = false, side = "note", finishing = false, reviewOver = false;
    let start;
    const PLACE = "place", localStorage = { setItem: (_, value) => start = JSON.parse(value) };
    { const reviewing = previous, backToSourceNote = { current: back }, linkedNow = { current: !!back && back.skill === skill }; ${save} }
    const useState = initial => [initial], useRef = current => ({ current });
    ${load}
    ${way}
    return { ...reviewing, way: backToSourceNote.current };
  `));
  for (const before of [null, "origin"]) {
    const paused = { before, exercise: "checked" };
    expect(reopen({ pick: ["a"], short: true, paused }, "passage", null, null)).toMatchObject({ pick: ["a"], short: true, paused, first: "checked", way: null });
    // On the skill its note linked to, and on a source opened from there: Back still leads to the passage.
    const link = { source: "passage", skill: "learning" };
    for (const openId of [null, "other"]) expect(reopen({ pick: ["a"], paused }, openId, "learning", link)).toMatchObject({ paused, first: "checked", way: link });
  }
  // Nothing over it any more: Review is no longer paused.
  expect(reopen({ pick: ["a"], paused: { before: null, exercise: "checked" } }, null, null, null).paused).toBeUndefined();
  expect(reopen({ pick: null, source: "original" }, "passage", null, null).paused).toBeUndefined();
});

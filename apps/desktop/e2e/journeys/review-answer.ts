import type { Page } from "playwright";
import { isFact, typeFact, hold, isHeld, journey, ore, oreCalls, passageIn, release, reveal, startReview, until } from "../harness";

// Answering an exercise in Review: hints, a Fact's second try, the rating bar. Split from review.ts when it passed
// 3,000 lines and its CI part ran into the 15-minute limit (#608).

// The guidebook's rule for "nothing comes back" (L246: add cues) and the brief's "a hint before a blank attempt":
// Hint shows the first key point's first letters, More gives half its words, then only No idea or Check is left.
journey("review: Hint before No idea shows first letters, then half the words; the rating records the hints taken and its suggestion is no higher than Hard", async (page) => {
  const calls = oreCalls(page);
  const q = page.locator(".review-q");
  try {
    await startReview(page, null);
    const hint = page.getByRole("button", { name: "Hint", exact: true });
    // Pass Fact exercises until an Explain one: its hint is its first key point.
    await q.waitFor();
    for (let n = 0; n < 8 && (await isFact(page)); n++) {
      const was = await page.locator(".review-card").getAttribute("data-id");
      await page.keyboard.press("Meta+KeyL");
      await until("the next exercise", async () => (await page.locator(".review-card").getAttribute("data-id")) !== was);
    }
    if (await isFact(page)) throw new Error("no Explain exercise came up");
    const field = page.locator(".review-card textarea").first();
    await field.click();
    await hint.click();
    if (!(await field.evaluate((el) => el === document.activeElement))) throw new Error("Hint took the caret out of his answer");
    const shown = page.getByLabel("Hint", { exact: true });
    const first = await shown.innerText();
    if (!/^\p{L}_*/u.test(first) || !first.includes("_")) throw new Error(`the first hint should be first letters and blanks: ${first}`);
    // ⌘' from the answer field gives the second, which shows whole words; then the hint button is gone.
    await page.getByRole("textbox", { name: "Your answer" }).focus();
    await page.keyboard.press("Meta+Quote");
    await until("the second hint shows whole words", async () => (await shown.innerText()) !== first && /\p{L}{2}/u.test(await shown.innerText()));
    if (await page.getByRole("button", { name: /^(Hint|More)$/ }).count()) throw new Error("a third hint was offered");
    await page.getByRole("textbox", { name: "Your answer" }).fill("Something I recalled with the hint");
    if (await page.getByText("⌘'").count()) throw new Error("the key bar still offers a hint once both are taken");
    await page.getByRole("radio", { name: "Think so" }).click();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await page.getByRole("button", { name: "Good", exact: true }).waitFor();
    await passageIn(page);
    // Marking every key point got would suggest Good; with hints taken the suggestion stops at Hard.
    for (const box of await page.locator(".quiz-points .quiz-mark").all()) if ((await box.getAttribute("aria-pressed")) !== "true") await box.click();
    await until("Hard is suggested", async () => (await page.locator(".rate-2.suggested").count()) === 1);
    await page.getByRole("button", { name: "Hard", exact: true }).click();
    await until("the rating is sent with its hints", async () => calls.calls.some((a) => a[0] === "review" && a.includes("--cued=2") && a.includes("--rating=2")));
  } finally {
    await calls.undoAll();
    if (await page.locator(".review").count()) await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" }).catch(() => {});
  }
});

journey("review: an Explain rated before its check lands moves on, and the grade is added to that rating (F2306)", async (page) => {
  const calls = oreCalls(page);
  try {
    await startReview(page, null);
    await page.locator(".review-q").waitFor();
    for (let n = 0; n < 8 && (await isFact(page)); n++) {
      const was = await page.locator(".review-card").getAttribute("data-id");
      await page.keyboard.press("Meta+KeyL");
      await until("the next exercise", async () => (await page.locator(".review-card").getAttribute("data-id")) !== was);
    }
    if (await isFact(page)) throw new Error("no Explain exercise came up");
    const id = (await page.locator(".review-card").getAttribute("data-id"))!;
    // A mark for each key point he was shown: a grade of other points is let go.
    const covered = ((await ore("card", "show", id)) as { rubric: string[] }).rubric.map(() => true);
    await page.evaluate((covered) => void ((window as unknown as MockReplyWindow).__ORE_REPLY = { grade: { rating: 2, gaps: [], feedback: "", covered, evidence: covered.map(() => ""), ai: { vendor: "claude", model: "m", prompt_version: "grade@5" } } }), covered);
    await hold(page, "grade");
    await page.getByRole("textbox", { name: "Your answer" }).fill("What I remember of it");
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await until("the check is out", () => isHeld(page, "grade"));
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("the next exercise", async () => (await page.locator(".review-card").getAttribute("data-id")) !== id);
    await release(page, "grade");
    await until("the grade is added to his rating", async () => calls.calls.some((a) => a[0] === "review" && a[1] === id && a.some((x) => x.startsWith("--grade=")) && a.includes("--ai-rating=2")));
  } finally {
    await page.evaluate(() => void delete (window as unknown as MockReplyWindow).__ORE_REPLY);
    await calls.undoAll();
    if (await page.locator(".review").count()) await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" }).catch(() => {});
  }
});

// On a blank line Return reveals the answer, so it only belongs on Check after he types (D359).
async function factCheckKey(page: Page, key: string) {
  await page.getByRole("button", { name: "Check", exact: true }).hover();
  await until(`Check's hint shows ${key}`, async () => (await page.getByRole("tooltip").locator("kbd").allInnerTexts()).join() === key);
}

const skipFact = (attempt: string) => async (page: Page) => {
  const calls = oreCalls(page);
  await startReview(page, null);
  for (let n = 0; n < 8 && !(await isFact(page)); n++) {
    const was = await page.locator(".review-card").getAttribute("data-id");
    await page.keyboard.press("Meta+KeyL");
    await until("the next exercise", async () => (await page.locator(".review-card").getAttribute("data-id")) !== was);
  }
  if (!(await isFact(page))) throw new Error("no Fact exercise came up");
  await page.getByLabel("Your answer").fill(attempt);
  await factCheckKey(page, attempt ? "↵" : "⌘↵");
  await page.getByRole("button", { name: "No idea", exact: true }).click();
  await page.locator(".review-rate .rate-1.suggested").waitFor();
  if (!(await page.locator(".review-answer").innerText()).trim()) throw new Error("missing feedback");
  if (attempt) {
    if ((await page.locator(".quiz-yours").allTextContents())[0] !== attempt) throw new Error("No idea lost the words he typed");
  } else if (await page.locator(".quiz-yours").count()) throw new Error("the empty answer still takes up a panel");
  if (await page.locator(".review-rate button").count() !== 4 || calls.calls.some(([command]) => command === "review")) throw new Error("No idea took away his choice of rating");
  await page.keyboard.press("Escape");
};

journey("review: No idea on an empty Fact shows the answer directly and waits for his rating", skipFact(""));
journey("review: No idea keeps what he typed on a Fact for comparison only", skipFact("A partial thought"));

// D358 on a Fact exercise: the hint is drawn from its answer, and a hinted answer that matches suggests Hard, not Good.
journey("review: a Fact exercise has the same Hint: its answer as first letters, then more; a right answer after a hint suggests Hard", async (page) => {
  const calls = oreCalls(page);
  const q = page.locator(".review-q");
  try {
    await startReview(page, null);
    await q.waitFor();
    for (let n = 0; n < 8 && !(await isFact(page)); n++) {
      const was = await page.locator(".review-card").getAttribute("data-id");
      await page.keyboard.press("Meta+KeyL");
      await until("the next exercise", async () => (await page.locator(".review-card").getAttribute("data-id")) !== was);
    }
    if (!(await isFact(page))) throw new Error("no Fact exercise came up");
    const id = (await page.locator(".review-card").getAttribute("data-id"))!;
    const { answer } = (await ore("card", "show", id)) as { answer: string };
    // ⌘' from the answer box, as on an Explain one.
    await page.getByLabel("Your answer").focus();
    await page.keyboard.press("Meta+Quote");
    const shown = page.getByLabel("Hint", { exact: true });
    const first = await shown.innerText();
    if (!first.includes("_") || first === answer) throw new Error(`the first hint should hide most of the answer: ${first}`);
    if (await page.locator(".review-answer").count()) throw new Error("the hint showed the answer");
    await page.getByRole("button", { name: "More", exact: true }).click();
    await until("the second hint shows more", async () => (await shown.innerText()) !== first);
    if (await page.getByRole("button", { name: /^(Hint|More)$/ }).count()) throw new Error("a third hint was offered");
    await page.getByLabel("Your answer").fill(answer);
    await page.getByRole("radio", { name: "Think so" }).click();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await until("Hard is suggested, not Good", async () => (await page.locator(".rate-2.suggested").count()) === 1);
    await passageIn(page);
    await page.getByRole("button", { name: "Hard", exact: true }).click();
    await until("the rating is sent with its hints", async () => calls.calls.some((a) => a[0] === "review" && a.includes("--cued=2") && a.includes("--rating=2")));
  } finally {
    await calls.undoAll();
    if (await page.locator(".review").count()) await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" }).catch(() => {});
  }
});

type MockReplyWindow = { __ORE_REPLY?: object };
const factGrade = (page: Page, rating: number) => page.evaluate((rating) => void ((window as unknown as MockReplyWindow).__ORE_REPLY = { grade: { rating, gaps: [], feedback: "", covered: [], evidence: [], ai: { vendor: "mock", model: "reader", prompt_version: "7" } } }), rating);

// D372: a wrong typed Fact went straight to the answer, so a slip or a near miss cost the retrieval
// the try was for (Brilliant's "Try again / See answer", Speak's "Retry").
journey("review: a wrong typed Fact with a short answer gets one more try before the answer shows; right on it suggests Hard", async (page) => {
  const calls = oreCalls(page);
  const short = async () => {
    if (!(await isFact(page))) return null;
    const { answer } = (await ore("card", "show", (await page.locator(".review-card").getAttribute("data-id"))!)) as { answer: string };
    return answer.trim().split(/\s+/).length <= 3 && !/[\d=$`]/.test(answer) ? answer : null;
  };
  try {
    await startReview(page, null);
    await page.locator(".review-q").waitFor();
    let answer = await short();
    for (let n = 0; n < 14 && !answer; n++) {
      const was = await page.locator(".review-card").getAttribute("data-id");
      await page.keyboard.press("Meta+KeyL");
      await until("the next exercise", async () => (await page.locator(".review-card").getAttribute("data-id")) !== was);
      answer = await short();
    }
    if (!answer) throw new Error("no Fact exercise with a short answer came up");
    const box = page.getByLabel("Your answer");
    await factGrade(page, 1);
    await typeFact(page, "wrongword");
    const retry = page.locator(".review-retry");
    await retry.waitFor();
    // The same line says "Reading your answer…" first, while the grader reads other wording (D388).
    await until("the line asks for one more try", async () => (await retry.innerText()) === "Not a match. One more try.");
    if (await page.locator(".review-answer").count()) throw new Error("the answer showed before his second try");
    if ((await box.getAttribute("data-tried")) === null) throw new Error("the box isn't marked as a second try");
    await until("the box has focus again", () => box.evaluate((b) => b === document.activeElement));
    if (await page.getByRole("radio", { name: "Think so" }).count()) throw new Error("how sure is asked a second time");
    if (!(await page.getByRole("button", { name: "Show answer", exact: true }).count())) throw new Error("No idea did not become Show answer");
    // His first try is selected, so typing replaces it; ↵ checks again and this time shows the answer.
    await page.keyboard.type(answer);
    await page.keyboard.press("Enter");
    await page.locator(".review-answer").waitFor();
    await until("Hard is suggested, not Good", async () => (await page.locator(".rate-2.suggested").count()) === 1);
    await passageIn(page);
    await page.getByRole("button", { name: "Hard", exact: true }).click();
    await until("the rating is sent with its second try", async () => calls.calls.some((a) => a[0] === "review" && a.includes("--retried") && a.includes("--rating=2")));
  } finally {
    await page.evaluate(() => void delete (window as unknown as MockReplyWindow).__ORE_REPLY);
    await calls.undoAll();
    if (await page.locator(".review").count()) await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" }).catch(() => {});
  }
});

journey("review: on a second try, Show answer shows the answer and keeps what he first typed as his; leaving and coming back is still the second try", async (page) => {
  const calls = oreCalls(page);
  const short = async () => {
    if (!(await isFact(page))) return null;
    const { answer } = (await ore("card", "show", (await page.locator(".review-card").getAttribute("data-id"))!)) as { answer: string };
    return answer.trim().split(/\s+/).length <= 3 ? answer : null;
  };
  const find = async () => {
    await startReview(page, null);
    await page.locator(".review-q").waitFor();
    let answer = await short();
    for (let n = 0; n < 14 && !answer; n++) {
      const was = await page.locator(".review-card").getAttribute("data-id");
      await page.keyboard.press("Meta+KeyL");
      await until("the next exercise", async () => (await page.locator(".review-card").getAttribute("data-id")) !== was);
      answer = await short();
    }
    if (!answer) throw new Error("no Fact exercise with a short answer came up");
  };
  try {
    await find();
    const id = await page.locator(".review-card").getAttribute("data-id");
    await factGrade(page, 1);
    // With no pick of how sure he is, which the second try must not need either.
    await page.getByLabel("Your answer").fill("wrongword");
    await page.keyboard.down("Enter");
    await page.locator("#review-retry", { hasText: "One more try" }).waitFor();
    // Still held: its repeats don't spend the second try.
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    if (!(await page.locator("#review-retry").count())) throw new Error("a held ↵ showed the answer before the second try");
    // Left and started again: the same exercise is still on its second try, not given a fresh first one.
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
    await find();
    if ((await page.locator(".review-card").getAttribute("data-id")) !== id) throw new Error("another exercise came up");
    await page.locator(".review-retry").waitFor();
    // He clears the box and asks for the answer: his first try is what shows as his.
    await page.getByLabel("Your answer").fill("");
    await factCheckKey(page, "⌘↵");
    await page.getByRole("button", { name: "Show answer", exact: true }).click();
    await page.locator(".review-answer").waitFor();
    if (!(await page.locator(".quiz-yours").innerText()).includes("wrongword")) throw new Error("his first try isn't shown as his answer");
    if (await page.locator(".review-rate .suggested").count()) throw new Error("a wrong answer suggested a rating");
    // Shown without a second attempt: the rating says no second try was made.
    await passageIn(page);
    await page.getByRole("button", { name: "Again", exact: true }).click();
    await until("the rating is sent", async () => calls.calls.some((a) => a[0] === "review" && a.includes("--rating=1")));
    if (calls.calls.some((a) => a[0] === "review" && a.includes("--retried"))) throw new Error("Show answer was logged as a second try");
    if (calls.calls.some((a) => a[0] === "review" && a.some((x) => x.startsWith("--confidence")))) throw new Error("a confidence he never picked was logged");
  } finally {
    await page.evaluate(() => void delete (window as unknown as MockReplyWindow).__ORE_REPLY);
    await calls.undoAll();
    if (await page.locator(".review").count()) await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" }).catch(() => {});
  }
});

journey("review: the four ratings sit in the bottom bar and do not move when the passage loads (F865)", async (page) => {
  await startReview(page, /Learning/);
  // The passage's read held back, as a slow library is: the ratings are there before it.
  await hold(page, "show");
  try {
    await reveal(page);
    const rate = page.locator(".review-rate");
    await rate.waitFor();
    const boxes = () => rate.locator("button").evaluateAll((bs) => bs.map((b) => { const r = b.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}`; }).join(" "));
    const before = await boxes();
    await until("the passage is being read", () => isHeld(page, "show"));
    await release(page, "show");
    await passageIn(page);
    const after = await boxes();
    if (after !== before) throw new Error(`the ratings moved when the passage loaded: ${before} then ${after}`);
    // In the bar: under the scrolling page, in line with the exercise's column.
    const at = await page.evaluate(() => {
      const r = document.querySelector(".review-rate")!.getBoundingClientRect();
      const body = document.querySelector(".review-body")!.getBoundingClientRect();
      const card = document.querySelector(".review-card")!.getBoundingClientRect();
      // More below, the key points say, under a long answer: the text fades into the bar (month rehearsal, course M8).
      const fade = getComputedStyle(document.querySelector(".review-bar")!, "::before");
      if (!fade.backgroundImage.includes("gradient") || parseFloat(fade.height) < 24) throw new Error("the text is cut clean at the bar");
      return { below: r.top >= body.bottom, left: Math.round(r.left - card.left), right: Math.round(r.right - card.right) };
    });
    if (!at.below || at.left || at.right) throw new Error(`the ratings are not in the bar under the exercise's column: ${JSON.stringify(at)}`);
  } finally {
    // No hold left armed for the next journey, whichever way this one went.
    await page.evaluate(() => delete (window as unknown as { __ORE_HOLD?: Record<string, unknown> }).__ORE_HOLD?.show);
    await release(page, "show").catch(() => {});
  }
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

// Tyler, 2026-11-30: a Fact is right when it shows the knowledge, however he words it ("Because of that" for
// "Because." was "Not a match", F1025). What code can't match the grader reads before anything calls it a miss.
journey("review: a Fact answered in other words is read by the grader: right suggests Good with no second try, wrong gets the second try (F1025)", async (page) => {
  const calls = oreCalls(page);
  const short = async () => {
    if (!(await isFact(page))) return null;
    const { answer } = (await ore("card", "show", (await page.locator(".review-card").getAttribute("data-id"))!)) as { answer: string };
    return answer.trim().split(/\s+/).length <= 3 && !/[\d=$`]/.test(answer) ? answer : null;
  };
  try {
    await startReview(page, null);
    await page.locator(".review-q").waitFor();
    let answer = await short();
    for (let n = 0; n < 14 && !answer; n++) {
      const was = await page.locator(".review-card").getAttribute("data-id");
      await page.keyboard.press("Meta+KeyL");
      await until("the next exercise", async () => (await page.locator(".review-card").getAttribute("data-id")) !== was);
      answer = await short();
    }
    if (!answer) throw new Error("no Fact exercise with a short answer came up");
    // Wrong, the grader says: the second try, as before.
    await factGrade(page, 1);
    await typeFact(page, "wrongword entirely");
    await page.locator(".review-retry", { hasText: "Not a match. One more try." }).waitFor();
    // Right in his own words on that try: the answer shows and Hard is suggested (a second try, D372), not nothing.
    await factGrade(page, 3);
    await page.keyboard.type(`${answer.replace(/[.!?]+$/, "")} of that kind`);
    await page.keyboard.press("Enter");
    await page.locator(".review-answer").waitFor();
    await until("right in other words is suggested as a match is", async () => (await page.locator(".rate-2.suggested").count()) === 1);
    // His rating says which AI read the answer, as an Explain's does (D21).
    await page.keyboard.press("2");
    await until("the rating names the grader", async () => calls.calls.some((a) => a[0] === "review" && a.includes("--ai-by=mock reader 7")));
  } finally {
    await page.evaluate(() => void delete (window as unknown as MockReplyWindow).__ORE_REPLY);
    await calls.undoAll();
    if (await page.locator(".review").count()) await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" }).catch(() => {});
  }
});

journey("review: No idea pressed while the grader is still reading his Fact shows the answer, and the late reading changes nothing (real-use round 5)", async (page) => {
  const calls = oreCalls(page);
  try {
    await startReview(page, null);
    await page.locator(".review-q").waitFor();
    const short = async () => {
      if (!(await isFact(page))) return false;
      const { answer } = (await ore("card", "show", (await page.locator(".review-card").getAttribute("data-id"))!)) as { answer: string };
      return answer.trim().split(/\s+/).length <= 3 && !/[\d=$`]/.test(answer);
    };
    for (let n = 0; n < 14 && !(await short()); n++) {
      const was = await page.locator(".review-card").getAttribute("data-id");
      await page.keyboard.press("Meta+KeyL");
      await until("the next exercise", async () => (await page.locator(".review-card").getAttribute("data-id")) !== was);
    }
    if (!(await short())) throw new Error("no Fact exercise with a short answer came up");
    await page.evaluate(() => void ((window as unknown as MockReplyWindow).__ORE_REPLY = { grade: { rating: 1, gaps: [], feedback: "", covered: [], evidence: [] } }));
    await hold(page, "grade");
    await typeFact(page, "wrongword entirely");
    await until("the grader is reading", () => isHeld(page, "grade"));
    await page.keyboard.press("Meta+Backspace");
    await page.locator(".review-answer").waitFor();
    await release(page, "grade");
    await page.waitForTimeout(400);
    if (await page.locator(".review-retry", { hasText: "One more try" }).count()) throw new Error("the late reading opened a second try on an exercise already answered");
    if ((await page.locator(".quiz-yours").allTextContents())[0] !== "wrongword entirely") throw new Error("⌘⌫ lost his written comparison");
    await page.keyboard.press("1");
    await until("the rating is sent", async () => calls.calls.some((a) => a[0] === "review" && a.includes("--rating=1")));
    if (calls.calls.some((a) => a[0] === "review" && a.includes("--retried"))) throw new Error("No idea was logged as a second try");
    if (calls.calls.some((a) => a[0] === "review" && (!a.includes("--confidence=1") || a.some((arg) => /^--(answer|ai-rating|ai-by)=/.test(arg))))) throw new Error("No idea recorded an answer or a grade");
  } finally {
    await page.evaluate(() => void delete (window as unknown as MockReplyWindow).__ORE_REPLY);
    await calls.undoAll();
    if (await page.locator(".review").count()) await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" }).catch(() => {});
  }
});

journey("review: a checked Fact he left before rating comes back checked after the app reopens, its ratings there, with no second Check (F1183)", async (page) => {
  const calls = oreCalls(page);
  const find = async () => {
    await startReview(page, null);
    await page.locator(".review-q").waitFor();
    for (let n = 0; n < 14 && !(await isFact(page)); n++) {
      const was = await page.locator(".review-card").getAttribute("data-id");
      await page.keyboard.press("Meta+KeyL");
      await until("the next exercise", async () => (await page.locator(".review-card").getAttribute("data-id")) !== was);
    }
    if (!(await isFact(page))) throw new Error("no Fact exercise came up");
  };
  try {
    await find();
    const id = await page.locator(".review-card").getAttribute("data-id");
    await typeFact(page, undefined, "Sure");
    await page.locator(".review-answer").waitFor();
    await page.getByRole("button", { name: "Good", exact: true }).waitFor();
    await page.waitForTimeout(400);
    // The app quits with the ratings on screen.
    await page.reload();
    await find();
    if ((await page.locator(".review-card").getAttribute("data-id")) !== id) throw new Error("another exercise came up");
    await page.locator(".review-answer").waitFor({ timeout: 4000 }).catch(() => { throw new Error("the checked exercise came back unchecked: he has to Check again"); });
    await passageIn(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("the rating is sent once, as Sure", async () => calls.calls.filter((a) => a[0] === "review" && a.includes(id!)).length === 1 && calls.calls.some((a) => a[0] === "review" && a.includes("--rating=3")));
    // Rated: nothing of it is kept for a later day.
    await until("the rated exercise's check is no longer kept", () => page.evaluate((id) => !(localStorage.getItem("ore.review-checked") ?? "").includes(id!), id));
  } finally {
    await calls.undoAll();
    if (await page.locator(".review").count()) await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" }).catch(() => {});
  }
});

// F1683
journey("review: leaving a first attempt behind never skips a check of the same words on a different Fact", async (page) => {
  const later = async () => {
    const was = await page.locator(".review-card").getAttribute("data-id");
    await page.keyboard.press("Meta+KeyL");
    await until("the next exercise is ready", async () => page.locator(".review-card").evaluateAll((cards, before) => !!cards[0]?.getAttribute("data-id") && cards[0].getAttribute("data-id") !== before, was));
    await page.locator(".review-q").waitFor();
  };
  const nextShort = async () => {
    for (let n = 0; n < 22; n++) {
      if (await isFact(page)) {
        const { answer } = await ore("card", "show", (await page.locator(".review-card").getAttribute("data-id"))!) as { answer: string };
        if (answer.trim().split(/\s+/).length <= 3 && !/[\d=$`]/.test(answer)) return;
      }
      await later();
    }
    throw new Error("expected a short typed Fact");
  };
  // The seed has one short verbal Fact. Give the numerical one a verbal answer for this check too.
  const due = await ore("due", "--all") as { id: string; kind: string; question: string }[];
  const numeric = due.find((e) => e.kind === "card" && e.question.includes("Karpicke"))!;
  const saved = await ore("card", "show", numeric.id) as { answer: string };
  try {
    await ore("card", "set", numeric.id, "--answer", "One half");
    await startReview(page, null);
    await page.locator(".review-q").waitFor();
    await nextShort();
    await factGrade(page, 1);
    await typeFact(page, "the same words");
    await page.locator(".review-retry", { hasText: "One more try" }).waitFor();
    await later();
    await nextShort();
    await factGrade(page, 3);
    await typeFact(page, "the same words");
    await page.locator(".rate-3.suggested").waitFor({ timeout: 3500 });
  } finally {
    await ore("card", "set", numeric.id, "--answer", saved.answer);
    await page.evaluate(() => void delete (window as unknown as MockReplyWindow).__ORE_REPLY);
    if (await page.locator(".review").count()) await page.keyboard.press("Escape");
  }
});

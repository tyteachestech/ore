import { describe, expect, test } from "bun:test";
import { authorsUnder, bookOwner, FILE_NAMED, nber, opinion, opinionParts, owner, printedDate, reference, strayTitle, tidied, unmixed, unplotted } from "../src/ingest/pdf-facts.ts";
import { authorList } from "../src/ingest/check.ts";

describe("what a PDF's first page says of it", () => {
  const under = (...l: string[]) => authorsUnder(["Counting Boats at Dusk", ...l], "Counting Boats at Dusk");
  test("a PDF's authors are read from under its title, and a place or a heading there is no one", () => {
    expect(under("Ada Reyes, Tomas Bell, Mo Lind, Jean van der Berg,", "Sofia Marsh and Werner Vogt", "Harbour.com")).toEqual(["Ada Reyes", "Tomas Bell", "Mo Lind", "Jean van der Berg", "Sofia Marsh", "Werner Vogt"]);
    expect(under("Ada Reyes ada@quay.example", "Tomas Bell tomas@quay.example", "Department of Boats")).toEqual(["Ada Reyes", "Tomas Bell"]);
    expect(under("Ada Reyes * 1 Tomas Bell * 1 Mo Lind 2 Sofia Marsh 1 2", "Abstract")).toEqual(["Ada Reyes", "Tomas Bell", "Mo Lind", "Sofia Marsh"]);
    expect(under("Ada Reyes", "Harbour Associates, Inc.")).toEqual(["Ada Reyes"]);
    expect(under("Ada Reyes †", "Abstract")).toEqual(["Ada Reyes"]);
    expect(under("Taking Counts Improves Memory", "Ada L. Reyes, III, and Tomas D. Bell", "Harbour University")).toEqual(["Ada L. Reyes III", "Tomas D. Bell"]);
    expect(under("What one learns from the quay.", "ADA REYES", "INTRODUCTION")).toEqual(["Ada Reyes"]);
    expect(under("OpenHarbour", "Abstract")).toEqual(["OpenHarbour"]);
    expect(authorsUnder(["Harbour Lecture notes", "Ada Reyes", "Part one"], "Harbour Lecture notes")).toEqual(["Ada Reyes"]);
    expect(authorsUnder(["Counting Boats", "Ada Reyes", "This is a preliminary version."], "Counting Boats", (i) => i < 2)).toEqual(["Ada Reyes"]);
    for (const none of [["Santa Barbara", "The harbour lies south."], ["Working Paper", "Abstract text"], ["Harbour Press", "New York, London, Paris"], ["The keeper counts boats.", "Every dusk."]]) expect(under(...none)).toEqual([]);
  });
  test("a PDF's date is the one it prints: a decision, a journal's line, a day alone, or its one copyright year", () => {
    expect(printedDate(["No. 20–1. Argued October 31, 2022—Decided June 29, 2023*"])).toBe("June 29, 2023");
    expect(printedDate(["Journal of Machine Learning Research 15 (2014) 1929-1958 Submitted 11/13; Published 6/14"])).toBe("2014-06");
    expect(printedDate(["Counting Boats", "August 23, 2026"])).toBe("August 23, 2026");
    expect(printedDate(["Counting Boats", "Draft of May 2024"])).toBe("2024-05");
    expect(printedDate(["Counting Boats", "© 1978 ACM 0001-0782/78"])).toBe("1978");
    expect(printedDate(["Counting Boats", "© 1978 Quay", "© 1984 Pier"])).toBeUndefined();
    expect(printedDate(["Counting Boats", "© 2008–2010 Quay"])).toBeUndefined();
    expect(printedDate(["Counting Boats", "They met on May 3, 1999 in the harbour."])).toBeUndefined();
  });
  test("an NBER paper has its title, its authors and its month, not its number", () => {
    expect(nber(["NBER WORKING PAPER SERIES", "BOATS AT", "WORK", "Ada Reyes", "Tomas Bell", "Working Paper 31161 http://www.nber.org/papers/w31161", "Cambridge, MA 02138", "April 2023, revised November 2023"])).toEqual({ title: "BOATS AT WORK", authors: ["Ada Reyes", "Tomas Bell"], date: "2023-04" });
    expect(FILE_NAMED.test("w31161")).toBe(true);
    expect(FILE_NAMED.test("printmgr file")).toBe(true);
    for (const real of ["Boats", "Abstract Algebra", "COVID19 and boats", "Ulysses"]) expect(FILE_NAMED.test(real)).toBe(false);
  });
  test("a title that holds the whole reference is the title and its author", () => {
    expect(reference("Study Strategies to Boost Learning, By Ada Reyes, Harbour Educator, Vol. 37")).toEqual({ title: "Study Strategies to Boost Learning", author: "Ada Reyes" });
    expect(reference("Can’t Some People Just Count? by Ada T. Reyes, Harbour Educator")).toEqual({ title: "Can’t Some People Just Count?", author: "Ada T. Reyes" });
    expect(reference("Learning by Doing")).toBeUndefined();
    expect(reference("What is learned by Heart")).toBeUndefined();
    expect(tidied("The HARBOUR Time- Sharing System")).toBe("The HARBOUR Time- Sharing System".replace("- ", "-"));
    expect(tidied("Boats in a Linked Harbour∗")).toBe("Boats in a Linked Harbour");
  });
  test("a court's opinion has its name, its day and an outline of whose opinions it holds", () => {
    expect(opinion("20-1199 Quay Assn., Inc. v. Harbour College (06/29/2023)")).toEqual({ title: "Quay Assn., Inc. v. Harbour College", date: "2023-06-29" });
    expect(opinionParts(["Syllabus\n\nText.", "Syllabus\n\nMore.", "CHIEF JUSTICE REYES delivered the opinion of the Court.\n\nI\n\nA\n\nThe quay.\n\nJUSTICE BELL wrote of it.", "JUSTICE LIND, with whom JUSTICE BELL joins, dissenting."]))
      .toEqual(["## Syllabus\n\nText.", "More.", "## CHIEF JUSTICE REYES delivered the opinion of the Court.\n\n### I\n\n#### A\n\nThe quay.\n\nJUSTICE BELL wrote of it.", "## JUSTICE LIND, with whom JUSTICE BELL joins, dissenting."]);
  });
  test("a chart drawn in letters is left out, and a bullet in the margin stays", () => {
    const l = (...t: string[]) => unplotted(t.map((text) => ({ text }))).map((x) => x.text);
    expect(l("Income", "•", "•", "•", "•", "|| | ||| ||", "|", "• • • ••", "Figure 2. Wages.")).toEqual(["Income", "Figure 2. Wages."]);
    expect(l("•", "A lamp", "•", "A chair", "- - -", "x + y")).toEqual(["•", "A lamp", "•", "A chair", "- - -", "x + y"]);
  });
  test("a maker's words round an author's name go", () => {
    expect(authorList(["Ada Reyes and Tomas Bell III and Mo A. Lind (Authors)"], { field: true })).toBe("Ada Reyes, Tomas Bell III, Mo A. Lind");
    expect(authorList(["U.S. Department of Boats and U.S. Department of Health and Human Services"], { field: true })).toBe("U.S. Department of Boats and U.S. Department of Health and Human Services");
    expect(authorList(["Ada Reyes*, Tomas W.Bell**"], { field: true })).toBe("Ada Reyes, Tomas W. Bell");
    expect(authorList(["W:CAR:MP:FP"], { field: true })).toBeUndefined();
    expect(owner("Copyright c©2017. Ada M. Reyes. All rights reserved.")).toBe("Ada M. Reyes");
    expect(owner("Boats and Harbours. Ada Reyes & Tomas H. Bell. Copyright © 2026. All rights reserved.")).toBe("Ada Reyes, Tomas H. Bell");
  });
});

describe("books, talks and papers the live check found", () => {
  const book = "An Introduction to Statistical Learning";
  test("a textbook's four writers, one to a line or side by side on its cover", () => {
    const four = ["Gareth James", "Daniela Witten", "Trevor Hastie", "Robert Tibshirani"];
    expect(authorsUnder([book, "with Applications in R", ...four], book)).toEqual(four);
    expect(authorsUnder([book, "with Applications in R", four.slice(0, 3).join(" "), four[3]!], book)).toEqual(four);
  });
  test("a name spaced out letter by letter, and names over where they work and an address", () => {
    expect(authorsUnder(["Shape Up", "Ship Work that Matters", "R y a n S i n g e r"], "Shape Up")).toEqual(["Ryan Singer"]);
    expect(authorsUnder(["Generative Training", "Alec Radford", "OpenAI alec@openai.com", "Ilya Sutskever", "OpenAI ilyasu@openai.com", "Abstract"], "Generative Training")).toEqual(["Alec Radford", "Ilya Sutskever"]);
  });
  test("a book's writer from its copyright page, only where the name stands on a page of its own", () => {
    const pages = [["Think Python"], ["Think Python", "Allen Downey", "Green Tea Press"], ["Copyright © 2015 Allen Downey.", "Green Tea Press"]];
    expect(bookOwner(pages)).toBe("Allen Downey");
    expect(bookOwner([["Think Python"], pages[2]!])).toBeUndefined();
    expect(owner("Copyright c 2008–2010 John Lafferty, Han Liu, and Larry Wasserman Do Not Distribute")).toBe("John Lafferty, Han Liu, Larry Wasserman");
  });
  test("a title that holds its speaker, its writer, a download's cover sheet or small capitals is the title alone", () => {
    expect(unmixed("Richard Hamming “You and Your Research”", [])).toEqual({ title: "You and Your Research", author: "Richard Hamming" });
    const mackay = "Information Theory, Inference, and Learning Algorithms";
    expect(unmixed(`${mackay} David J.C. MacKay`, [mackay, "David J.C. MacKay"])).toEqual({ title: mackay, author: "David J.C. MacKay" });
    expect(unmixed("The Long and Useful Life of Benjamin Franklin", ["The Long and Useful Life of", "Benjamin Franklin"])).toBeUndefined();
    expect(unmixed("Retrieval Practice Produces More Learning , et al.Jeffrey D. Karpicke , 772 (2011)", [])).toEqual({ title: "Retrieval Practice Produces More Learning", author: "Jeffrey D. Karpicke et al." });
    expect(unmixed("a few useful things to Know about machine Learning", ["communications of the acm", "by Pedro domingos"])).toEqual({ title: "A few useful things to know about machine learning", author: "Pedro Domingos" });
    expect(unmixed("iPhone repair for Everyone", ["A guide"])).toBeUndefined();
  });
  test("names over two lines, a third writer over a place of their own, and one beside where they work", () => {
    expect(authorsUnder(["Bigtable", "Fay Chang, Jeffrey Dean, Deborah A. Wallach", "Mike Burrows, Tushar Chandra", "Google, Inc."], "Bigtable")).toEqual(["Fay Chang", "Jeffrey Dean", "Deborah A. Wallach", "Mike Burrows", "Tushar Chandra"]);
    expect(authorsUnder(["Deep belief nets", "Geoffrey E. Hinton and Simon Osindero", "University of Toronto", "Yee-Whye Teh", "National University of Singapore", "Abstract"], "Deep belief nets")).toEqual(["Geoffrey E. Hinton", "Simon Osindero", "Yee-Whye Teh"]);
    expect(authorsUnder(["Monads for programming", "Philip Wadler, University of Glasgow", "Scotland"], "Monads for programming")).toEqual(["Philip Wadler"]);
  });
  test("a title field the page knows nothing of loses to the title the page prints", () => {
    const page = "MapReduce: Simplified Data Processing on Large Clusters Jeffrey Dean";
    expect(strayTitle("rfeet.qrk", "MapReduce: Simplified Data Processing", page)).toBe(true);
    expect(strayTitle("atc proceedings", "MapReduce: Simplified Data Processing", page)).toBe(true);
    expect(strayTitle("large clusters", "MapReduce: Simplified Data Processing", page)).toBe(false);
    expect(strayTitle("Counting Boats", "MapReduce: Simplified Data Processing", page)).toBe(false);
  });
  test("a day with its weekday, and the year of the conference a paper was given at", () => {
    expect(printedDate(["Foundations", "Thursday 4th January, 2018", "Copyright 2015. All rights reserved"])).toBe("4 January 2018");
    expect(printedDate(["A mission", "16-24 February 2020"])).toBe("24 February 2020");
    expect(printedDate(["Attention", "31st Conference on Neural Information Processing Systems (NIPS 2017), Long Beach, CA, USA."])).toBe("2017");
  });
});

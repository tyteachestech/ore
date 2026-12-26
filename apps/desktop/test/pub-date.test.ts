import { expect, test } from "bun:test";
import { pubDate } from "../src/original";

// The date under a source's title (D122: every source keeps its own date).
test("a source's published date reads as a date, never a wrong one", () => {
  expect(pubDate("2024-12-19")).toBe("Dec 19, 2024");
  expect(pubDate("2024-12-19T23:30:00-08:00")).toBe("Dec 19, 2024");
  expect(pubDate("2024-03")).toBe("Mar 2024");
  expect(pubDate("1999")).toBe("1999");
  // In words, as a journal's PDF gives it (month rehearsal, science M23).
  expect(pubDate("21 February 2022")).toBe("Feb 21, 2022");
  expect(pubDate("August 14, 2024")).toBe("Aug 14, 2024");
  expect(pubDate("February 2022")).toBe("Feb 2022");
  // A web page's header, read west of Greenwich: midnight there is still the day it says.
  const zone = process.env.TZ;
  process.env.TZ = "America/Los_Angeles";
  expect(pubDate("Mon, 21 Feb 2022 00:00:00 GMT")).toBe("Feb 21, 2022");
  expect(pubDate("Apr 5, 2024 UTC")).toBe("Apr 5, 2024");
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
  // The year after the time, as Unix writes a date.
  expect(pubDate("Fri Oct 25 12:32:37 2024")).toBe("Oct 25, 2024");
  expect(pubDate("Fri Oct 25 12:32:37 +0000 2024")).toBe("Oct 25, 2024");
  expect(pubDate("Oct 25")).toBeNull(); // no year said, none shown
  expect(pubDate("Feb 30, 2024")).toBeNull();
  expect(pubDate("8/7/2024")).toBeNull();
  expect(pubDate("yesterday")).toBeNull();
  expect(pubDate(undefined)).toBeNull();
});

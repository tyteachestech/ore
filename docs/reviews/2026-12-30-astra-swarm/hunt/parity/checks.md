# Failing comparisons · 653fec9c3

The final pass ran 39 commands in sequence under Bun on macOS. All 39 exited 1 on the intended comparisons. These are standalone hunt probes, outside the repository's test suite. A failing assertion here records a difference between paths at this revision. For probes that extract handlers or JSX, check the selectors again if those files move. The report describes the scope of each fixture. The KaTeX notices on isolated DOM fixtures were incidental. This transcript omits stack frames, source excerpts from thrown assertions and runtime banners.

Use the repo root as the working directory and set the same scratch environment for any command below.

```sh
export ORE_LIBRARY="$PWD/codex-out/parity/scratch" ORE_NO_ENRICH=1
```

### [PARITY-01] `birch-hidden-picks.ts`

```sh
bun codex-out/parity/birch-hidden-picks.ts
```

Exit 1

```text
After filing {
  visible: [ "c" ],
  stillPicked: [ "a", "b" ],
}
Archived {
  iPhone: [ "a", "b", "c" ],
  mac: [ "c" ],
}
AssertionError: Filing A and B removed them from No skill. Selecting C must not also archive A and B.
+ actual - expected

  [
+   'a',
+   'b',
    'c'
  ]

 generatedMessage: false,
     actual: [ "a", "b", "c" ],
   expected: [ "c" ],
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-01] `larch-picks.ts`

```sh
bun codex-out/parity/larch-picks.ts
```

Exit 1

```text
{
  tab: "loose",
  visible: 0,
  macPicked: 0,
  phonePicked: 2,
  nextAction: "Archive 2",
}
{
  tab: "sources",
  visible: 0,
  macPicked: 0,
  phonePicked: 2,
  nextAction: "Archive 2",
}
error: loose archived invisible sources a,b / sources archived invisible sources a,b
```

### [PARITY-02] `review.ts source`

```sh
bun codex-out/parity/review.ts source
```

Exit 1

```text
{
  desktop: {
    resume: true,
    current: "B",
    ended: [],
    forgotten: false,
  },
  mobile: {
    resume: false,
    current: null,
    ended: [ "run" ],
    forgotten: true,
  },
}
AssertionError: Leaving the passage must return to B with Later preserved
+ actual - expected

  {
+   current: null,
+   ended: [
+     'run'
+   ],
+   forgotten: true,
+   resume: false
-   current: 'B',
-   ended: [],
-   forgotten: false,
-   resume: true
  }

 generatedMessage: false,
     actual: {
  resume: false,
  current: null,
  ended: [Array ...],
  forgotten: true,
},
   expected: {
  resume: true,
  current: "B",
  ended: [],
  forgotten: false,
},
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-03] `birch-created-skill.ts`

```sh
bun codex-out/parity/birch-created-skill.ts
```

Exit 1

```text
{
  desktop: {
    skill: "mapping",
    undo: [ "Edit existing note", "Created skill Mapping" ],
  },
  iPhone: {
    skill: null,
    undo: [ "Edit existing note" ],
  },
}
AssertionError: A skill made through Search opens and is the next Undo, even before the library reloads
+ actual - expected

  {
+   skill: null,
-   skill: 'mapping',
    undo: [
      'Edit existing note',
-     'Created skill Mapping'
    ]
  }

 generatedMessage: false,
     actual: {
  skill: null,
  undo: [Array ...],
},
   expected: {
  skill: "mapping",
  undo: [Array ...],
},
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-03, PARITY-32] `larch-palette.ts`

```sh
bun codex-out/parity/larch-palette.ts
```

Exit 1

```text
{
  mac: {
    opened: "botany",
    newestUndo: "Created skill Botany",
    matches: [ "collection Greenhouse", "Rename collection Greenhouse" ],
  },
  iphone: {
    opened: "botany",
    newestUndo: "Pinned a source",
    matches: [],
  },
}
error: iPhone Search creation skips Undo / iPhone Search drops the exact collection hit
```

### [PARITY-04] `pine-notes.ts`

```sh
bun codex-out/parity/pine-notes.ts
```

Exit 1

```text
Warning: KaTeX doesn't work in quirks mode. Make sure your website has a suitable doctype.
[
  {
    before: "- Parent\n  - Keep",
    mac: "- Parent\n- Keep",
    iphone: "- Parent\n- Keep",
  }, {
    before: "- Keep",
    mac: "- Keep",
    iphone: "Keep",
  }, {
    before: "- [x] Keep",
    mac: "- [x] Keep",
    iphone: "Keep",
  }, {
    before: "1. Keep",
    mac: "1. Keep",
    iphone: "Keep",
  }
]
AssertionError: Outdent must preserve a top-level item including its checkbox
+ actual - expected

  [
    '- Parent\n- Keep',
+   'Keep',
+   'Keep',
+   'Keep'
-   '- Keep',
-   '- [x] Keep',
-   '1. Keep'
  ]

 generatedMessage: false,
     actual: [ "- Parent\n- Keep", "Keep", "Keep", "Keep" ],
   expected: [ "- Parent\n- Keep", "- Keep", "- [x] Keep",
  "1. Keep"
],
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-05] `maple-delete-draft.ts`

```sh
bun codex-out/parity/maple-delete-draft.ts
```

Exit 1

```text
{
  standardRowHoldMs: 500,
  draft: {
    label: "Retire exercise",
    events: [ "retired" ],
  },
  active: {
    label: "Retire exercise",
    events: [ "retired" ],
  },
  reference: {
    label: "Delete exercise",
    events: [ "confirm" ],
  },
}
AssertionError: D398 requires the same delete confirmation for a draft in Edit exercises as in Review
+ actual - expected

  {
    events: [
+     'retired'
-     'confirm'
    ],
+   label: 'Retire exercise'
-   label: 'Delete exercise'
  }

 generatedMessage: false,
     actual: {
  label: "Retire exercise",
  events: [Array ...],
},
   expected: {
  label: "Delete exercise",
  events: [Array ...],
},
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-06] `maple-remove.ts`

```sh
bun codex-out/parity/maple-remove.ts
```

Exit 1

```text
{
  mac: [
    [ "remove" ], [ "remove" ]
  ],
  phone: [
    [ "remove" ], [ "remove" ]
  ],
  phoneQuestion: [ "confirm" ],
}
AssertionError: Both Remove entries must ask before deleting a typed plan on iPhone [D398]
+ actual - expected

  [
    [
+     'remove'
-     'confirm'
    ],
    [
+     'remove'
-     'confirm'
    ]
  ]

 generatedMessage: false,
     actual: [
  [Array ...], [Array ...]
],
   expected: [
  [Array ...], [Array ...]
],
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-06] `cedar-skill.ts remove`

```sh
bun codex-out/parity/cedar-skill.ts remove
```

Exit 1

```text
Warning: KaTeX doesn't work in quirks mode. Make sure your website has a suitable doctype.
{
  removed: 1,
  confirmation: false,
}
AssertionError: Removing a plan with no passage must ask first on iPhone [D398]
+ actual - expected

  {
+   confirmation: false,
+   removed: 1
-   confirmation: true,
-   removed: 0
  }

 generatedMessage: false,
     actual: {
  removed: 1,
  confirmation: false,
},
   expected: {
  removed: 0,
  confirmation: true,
},
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-07, PARITY-08] `larch-hits.ts`

```sh
bun codex-out/parity/larch-hits.ts
```

Exit 1

```text
Reading {
  q: "mistletoe",
  mac: [ "Z" ],
  iphoneIndex: "[Mistletoe] grows high in the canopy.",
  iphoneRows: [],
}
Reading {
  q: "thrush",
  mac: [ "Z" ],
  iphoneIndex: "A [thrush] disperses seeds.",
  iphoneRows: [],
}
Reading {
  q: "parasites",
  mac: [ "Z" ],
  iphoneIndex: "[Parasites] often need copper.",
  iphoneRows: [],
}
Global {
  PHONE: false,
  flags: [ "--fold" ],
  returned: 2,
  groups: [
    [ "A", 501 ], [ "Z", 1 ]
  ],
}
Global {
  PHONE: true,
  flags: [ "--limit", "500" ],
  returned: 500,
  groups: [
    [ "A", 500 ]
  ],
}
error: missing skill search hit for mistletoe / missing skill search hit for thrush / missing skill search hit for parasites / iPhone cut a whole source from two matches and undercounted the other
```

### [PARITY-08] `search.ts limit`

```sh
bun codex-out/parity/search.ts limit
```

Exit 1

```text
Mac [ "--fold" ] row count 2 source IDs [ "a", "b" ] first snippet [Retrieval] practice 0 [Retrieval] practice 1 [Retrieval] practice 2 [Retrieval] practice 3…
iPhone [ "--limit", "500" ] row count 500 source IDs [ "a" ] first snippet [Retrieval] practice 0 [Retrieval] practice 1 [Retrieval] practice 2 [Retrieval] practice 3…
AssertionError: In the text should include the sources whose passages match
+ actual - expected

  [
    'a',
-   'b'
  ]

 generatedMessage: false,
     actual: [ "a" ],
   expected: [ "a", "b" ],
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-09] `search.ts labels`

```sh
bun codex-out/parity/search.ts labels
```

Exit 1

```text
Mac [ "--fold" ] row count 1 source IDs [ "b" ] first snippet [card] in my own words
iPhone [ "--limit", "500" ] row count 2 source IDs [ "a", "b" ] first snippet Test yourself tomorrow.
AssertionError: In the text should include the sources whose passages match
+ actual - expected

  [
+   'a',
    'b'
  ]

 generatedMessage: false,
     actual: [ "a", "b" ],
   expected: [ "b" ],
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-08, PARITY-09] `birch-search-index.ts`

```sh
bun codex-out/parity/birch-search-index.ts
```

Exit 1

```text
{
  mac: {
    keep: [],
    notes: [],
    actual: [ "a" ],
    water: [ "a", "z" ],
  },
  iPhone: {
    keep: [ "a" ],
    notes: [ "a" ],
    actual: [ "a" ],
    water: [ "a" ],
  },
}
AssertionError: Search should match the learner’s words and keep both matching sources
+ actual - expected

  {
    actual: [
      'a'
    ],
+   keep: [
+     'a'
+   ],
+   notes: [
+     'a'
+   ],
-   keep: [],
-   notes: [],
    water: [
      'a',
-     'z'
    ]
  }

 generatedMessage: false,
     actual: {
  keep: [Array ...],
  notes: [Array ...],
  actual: [Array ...],
  water: [Array ...],
},
   expected: {
  keep: [],
  notes: [],
  actual: [Array ...],
  water: [Array ...],
},
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-10] `aspen-note-find.ts`

```sh
bun codex-out/parity/aspen-note-find.ts
```

Exit 1

```text
Mac {
  open: true,
  scope: "note",
  matches: 2,
  panelShown: true,
  inert: false,
  findBarInSourcePane: true,
  hidden: false,
  offscreen: false,
}
iPhone {
  open: true,
  scope: "note",
  matches: 2,
  panelShown: true,
  inert: true,
  findBarInSourcePane: true,
  hidden: true,
  offscreen: true,
}
error: Find in note has two matches, but its Next and Close controls are inside the inert source pane
```

### [PARITY-10] `pine-find.ts`

```sh
bun codex-out/parity/pine-find.ts
```

Exit 1

```text
{
  mac: {
    PHONE: false,
    noteShown: true,
    query: "recall",
    barOpen: true,
    controlsInert: false,
  },
  iphone: {
    PHONE: true,
    noteShown: true,
    query: "recall",
    barOpen: true,
    controlsInert: true,
  },
}
AssertionError: Next, Previous and Close find must be reachable on the open note

true !== false

 generatedMessage: false,
     actual: true,
   expected: false,
   operator: "strictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-11] `maple-skill-note.ts`

```sh
bun codex-out/parity/maple-skill-note.ts
```

Exit 1

```text
App {
  skill: "physics",
  words: "pressure",
} findInNote prop true
phone/PhoneApp {
  skill: "physics",
} findInNote prop false
AssertionError: A skill note match should bring the matched words to the skill page
+ actual - expected

  {
    skill: 'physics',
-   words: 'pressure'
  }

 generatedMessage: false,
     actual: {
  skill: "physics",
},
   expected: {
  skill: "physics",
  words: "pressure",
},
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-12] `maple-search-review.ts`

```sh
bun codex-out/parity/maple-search-review.ts
```

Exit 1

```text
{
  dueSkills: 1,
  mac: [ "all" ],
  ios: [ "all" ],
}
{
  dueSkills: 2,
  mac: [ "What to review" ],
  ios: [ "all" ],
}
AssertionError: The same Start review search action must offer the same choice [D80]
+ actual - expected

  [
+   'all'
-   'What to review'
  ]

 generatedMessage: false,
     actual: [ "all" ],
   expected: [ "What to review" ],
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-13] `maple-plan-load.ts`

```sh
bun codex-out/parity/maple-plan-load.ts
```

Exit 1

```text
Draw the forces first try:test-plan pending / rejected / ready [
  {
    mac: "tries",
    phone: "note",
    ifReadingTapped: null,
  }, {
    mac: "tries",
    phone: "note",
    ifReadingTapped: null,
  }, {
    mac: "tries",
    phone: "tries",
    ifReadingTapped: null,
  }
]
AssertionError: A direct plan should stay in Tries for loading and retry, not show the note with inaccessible tools
+ actual - expected

  [
+   'note',
+   'note',
    'tries',
-   'tries',
-   'tries'
  ]

 generatedMessage: false,
     actual: [ "note", "note", "tries" ],
   expected: [ "tries", "tries", "tries" ],
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-13] `cedar-skill.ts try`

```sh
bun codex-out/parity/cedar-skill.ts try
```

Exit 1

```text
Warning: KaTeX doesn't work in quirks mode. Make sure your website has a suitable doctype.
{
  mac: true,
  phone: false,
  note: true,
  words: "SSketchingWhat could you show you can do?Your tries didn’t loadAsk a questionAlphaAsideBetaReadingQuestionsTriesRecall",
}
AssertionError: Opening a try while its file is unreadable should offer Try again on iPhone

false !== true

 generatedMessage: false,
     actual: false,
   expected: true,
   operator: "strictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-14, PARITY-15] `larch-reading.ts`

```sh
bun codex-out/parity/larch-reading.ts
```

Exit 1

```text
{
  macRename: true,
  phoneListRename: true,
  shelfRename: false,
  phoneListSelect: true,
  shelfSelect: false,
  macEditor: "read",
  phoneEditor: "read",
  onTop: "sources",
  rootInert: true,
  blocked: true,
  toolbarBlocked: true,
}
error: Up next Rename runs but never enters editing / Up next lacks Select / Edit exercises opens inside inert #root / The pick bar for Done or search hits is inside inert #root
```

### [PARITY-15] `birch-rename.ts`

```sh
bun codex-out/parity/birch-rename.ts
```

Exit 1

```text
Rename started editing {
  mac: true,
  iPhoneList: true,
  iPhoneUpNext: false,
}
AssertionError: Rename must open the editor on Up next, too
+ actual - expected

  {
    iPhoneList: true,
+   iPhoneUpNext: false,
-   iPhoneUpNext: true,
    mac: true
  }

 generatedMessage: false,
     actual: {
  mac: true,
  iPhoneList: true,
  iPhoneUpNext: false,
},
   expected: {
  mac: true,
  iPhoneList: true,
  iPhoneUpNext: true,
},
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-16] `maple-contents.ts`

```sh
bun codex-out/parity/maple-contents.ts
```

Exit 1

```text
Warning: KaTeX doesn't work in quirks mode. Make sure your website has a suitable doctype.
{
  parts: [ "First", "**Second**" ],
  drawn: [ "First", "Quoted heading", "Second" ],
  mac: {
    label: "Second",
    target: "Second",
  },
  phone: {
    label: "**Second**",
    target: "Quoted heading",
  },
}
AssertionError: A tap on the second Contents row should reach the second part, not a quotation
+ actual - expected

  {
+   label: '**Second**',
+   target: 'Quoted heading'
-   label: 'Second',
-   target: 'Second'
  }

 generatedMessage: false,
     actual: {
  label: "**Second**",
  target: "Quoted heading",
},
   expected: {
  label: "Second",
  target: "Second",
},
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-17] `review.ts stats`

```sh
bun codex-out/parity/review.ts stats
```

Exit 1

```text
{
  afterPhoneClose: {
    displayed: 1,
    reads: 1,
  },
  afterMacCloseEffect: {
    displayed: 2,
    reads: 2,
  },
  saved: 2,
}
AssertionError: Rating earned a proof but the still-open iPhone skill page did not reread it

1 !== 2

 generatedMessage: false,
     actual: 1,
   expected: 2,
   operator: "strictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-18] `cedar-shows.ts`

```sh
bun codex-out/parity/cedar-shows.ts
```

Exit 1

```text
Warning: KaTeX doesn't work in quirks mode. Make sure your website has a suitable doctype.
{
  recall: {
    dismissed: true,
    readingOpens: 0,
  },
  explained: {
    dismissed: true,
    readingOpens: 1,
  },
}
AssertionError: The iPhone tap dismissing Explained also activated Reading
+ actual - expected

  {
    dismissed: true,
+   readingOpens: 1
-   readingOpens: 0
  }

 generatedMessage: false,
     actual: {
  dismissed: true,
  readingOpens: 1,
},
   expected: {
  dismissed: true,
  readingOpens: 0,
},
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-19] `larch-rss.ts`

```sh
bun codex-out/parity/larch-rss.ts
```

Exit 1

```text
{
  desktop: [ "follow" ],
  search: [ "follow" ],
  phoneAdd: [
    [ "inbox", "--add", "https://example.org/feed.xml" ]
  ],
  phoneFollow: [
    [ "feed", "follow", "https://example.org/feed.xml" ]
  ],
  refusal: "That’s a podcast or blog feed, not one episode or post. Add the link of the episode or post you want instead.",
}
error: iPhone Add queues the exact RSS URL as a source, which the importer refuses
```

### [PARITY-20] `larch-first-feed.ts`

```sh
bun codex-out/parity/larch-first-feed.ts
```

Exit 1

```text
{
  tick: 1,
  views: {
    mac: "recent",
    phone: "later",
  },
  macVisible: 1,
  phoneVisible: 0,
}
error: First Follow succeeds but the phone stays on empty Later
```

### [PARITY-21] `larch-settings.ts`

```sh
bun codex-out/parity/larch-settings.ts
```

Exit 1

```text
{
  mac: {
    firstError: "Read refused",
    minutes: 20,
    error: null,
    slow: false,
    retry: true,
    loading: true,
  },
  phone: {
    firstError: "Read refused",
    minutes: 20,
    error: "Read refused",
    slow: false,
    retry: false,
    loading: false,
  },
}
error: Phone still displays the initial refusal beside successfully reloaded settings
```

### [PARITY-22, PARITY-28] `larch-add.ts`

```sh
bun codex-out/parity/larch-add.ts
```

Exit 1

```text
{
  platform: "Mac",
  key: "Enter",
  keyCode: 229,
  composing: false,
  fired: "",
}
{
  platform: "Mac",
  key: "Escape",
  keyCode: 229,
  composing: false,
  fired: "",
}
{
  platform: "Mac",
  key: "Enter",
  keyCode: 13,
  composing: true,
  fired: "",
}
{
  platform: "Mac",
  key: "Escape",
  keyCode: 27,
  composing: true,
  fired: "",
}
{
  platform: "iPhone",
  key: "Enter",
  keyCode: 229,
  composing: false,
  fired: "add",
}
{
  platform: "iPhone",
  key: "Escape",
  keyCode: 229,
  composing: false,
  fired: "close",
}
{
  platform: "iPhone",
  key: "Enter",
  keyCode: 13,
  composing: true,
  fired: "",
}
{
  platform: "iPhone",
  key: "Escape",
  keyCode: 27,
  composing: true,
  fired: "close",
}
{
  raw: "example.org showed a bot check instead of the page, so Ore couldn’t read it. Open it in your browser and add it from the browser (Browser tab in the add box, or `ore add --tab`), or paste its text here instead.",
  shown: "example.org showed a bot check instead of the page, so Ore couldn’t read it.",
  pasted: "text",
}
error: iPhone Enter during composition: add / iPhone Escape during composition: close / iPhone Escape during composition: close / D96: a local iPhone refuses the page without any next step
```

### [PARITY-23, PARITY-33, PARITY-34] `larch-menus.ts`

```sh
bun codex-out/parity/larch-menus.ts
```

Exit 1

```text
{
  mac: [
    "open", "review-source", "exercises", "rename", "restore", "skills", "importance", "original",
    "reveal", "copy", "path", "show"
  ],
  ios: [ "open", "restore" ],
  active: [ "open", "rename", "review-source", "exercises", "pin", "move", "original", "skills",
    "importance", "archive"
  ],
  absent: [ "review-source", "exercises", "rename", "skills", "importance", "original" ],
}
{
  start: "reading",
  next: "lesson0",
  status: "reading",
  mac: "Continue",
  ios: "Open",
}
{
  start: "done",
  next: "lesson1",
  status: "inbox",
  mac: "Open",
  ios: "Continue",
}
{
  emptyMac: "New posts land here. Highlight a passage or write a note to save a post to your library.",
  emptyPhone: "Follow a blog, a newsletter or a YouTube channel. Its posts land here, and only one you highlight or write a note on is saved.",
  keep: true,
}
error: Archive long press drops review-source, exercises, rename, skills, importance, original / The same lesson is called Continue on Mac, Open on iPhone / The same lesson is called Open on Mac, Continue on iPhone / The empty iPhone Feed denies the Keep option
```

### [PARITY-24] `pine-reader.ts transcript`

```sh
bun codex-out/parity/pine-reader.ts transcript
```

Exit 1

```text
{
  mobile: false,
  text: "Couldn’t get the transcript: Download failed. Reimport tries again.",
  retry: "Reimport",
}
{
  mobile: true,
  text: "Couldn’t get the transcript: Download failed. Reimport tries again.",
  retry: null,
}
AssertionError: Without Reimport, the recovery text must say where to retry
 generatedMessage: false,
     actual: false,
   expected: true,
   operator: "==",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-24] `pine-reader.ts deck`

```sh
bun codex-out/parity/pine-reader.ts deck
```

Exit 1

```text
{
  mobile: false,
  text: "This deck’s slides can’t be shown here. Open the original from ⋯ to see them.",
  open: "Open original",
}
{
  mobile: true,
  text: "This deck’s slides can’t be shown here. Open the original from ⋯ to see them.",
  open: null,
}
AssertionError: The slide error points to a missing Open original command
 generatedMessage: false,
     actual: false,
   expected: true,
   operator: "==",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-25] `maple-held-exercise.ts`

```sh
bun codex-out/parity/maple-held-exercise.ts
```

Exit 1

```text
{
  props: "actions={() => actions(c)}",
  HOLD_MS: 500,
  openedByHold: [ "control" ],
}
AssertionError: A 500 ms hold with 1 pt drift must give the iPhone exercise row the Mac's Retire menu [D145.4, D396]
 generatedMessage: false,
     actual: false,
   expected: true,
   operator: "==",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-26] `pine-reader.ts pin`

```sh
bun codex-out/parity/pine-reader.ts pin
```

Exit 1

```text
{
  mac: [ "Pin to top", "Unpin", null ],
  iphone: [ null, null, null ],
}
AssertionError: Pin and Unpin disappear from the iPhone source menu
+ actual - expected

  [
-   'Pin to top',
-   'Unpin',
    null,
+   null,
+   null
  ]

 generatedMessage: false,
     actual: [ null, null, null ],
   expected: [ "Pin to top", "Unpin", null ],
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-27] `maple-matches.ts`

```sh
bun codex-out/parity/maple-matches.ts
```

Exit 1

```text
{
  mac: [ "How do I prevent the first note slipping?" ],
  phone: [],
}
AssertionError: A source’s Reading row should identify the open question it may answer [D130]
+ actual - expected

+ []
- [
-   'How do I prevent the first note slipping?'
- ]

 generatedMessage: false,
     actual: [],
   expected: [ "How do I prevent the first note slipping?" ],
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-28] `birch-paste.ts`

```sh
bun codex-out/parity/birch-paste.ts
```

Exit 1

```text
{
  mac: "example.org showed a bot check instead of the page, so Ore couldn’t read it. Open it in your browser and add it from the browser (Browser tab in the add box, or `ore add --tab`), or paste its text here instead.",
  phone: "example.org showed a bot check instead of the page, so Ore couldn’t read it.",
  pasted: [
    {
      kind: "text",
      text: "The map of the world is a projection of a curved surface onto a plane.",
    }
  ],
}
AssertionError: A local iPhone library can recover a refused page by pasting the text in Add
 generatedMessage: false,
     actual: "example.org showed a bot check instead of the page, so Ore couldn’t read it.",
   expected: /paste/i,
   operator: "match",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-29] `pine-opening.ts`

```sh
bun codex-out/parity/pine-opening.ts
```

Exit 1

```text
{
  mac: [ "Spaced practice", "A. Writer" ],
  iphone: null,
}
AssertionError: While show is pending the iPhone Reader receives neither known title nor author
+ actual - expected

+ undefined
- [
-   'Spaced practice',
-   'A. Writer'
- ]

 generatedMessage: false,
     actual: undefined,
   expected: [ "Spaced practice", "A. Writer" ],
   operator: "deepStrictEqual",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-35] `aspen-diagram.ts`

```sh
bun codex-out/parity/aspen-diagram.ts
```

Exit 1

```text
Mac {"type":"div","attrs":{"className":"diagram-canvas"},"children":[{"type":"p","attrs":{"className":"diagram-opening","role":"status"},"children":["Opening…"]},null]}
iPhone {"type":"div","attrs":{"ref":{"current":null},"className":"diagram-stage"},"children":[null]}
error: After two seconds the Mac says Opening and the iPhone diagram area is blank
```

### [PARITY-30] `pine-audio.ts`

```sh
bun codex-out/parity/pine-audio.ts
```

Exit 1

```text
{
  phone: false,
  dock: "top",
  failures: [ "The recording hasn’t loaded. Its transcript is below.",
    "This recording won’t play here. Its transcript is below."
  ],
}
{
  phone: true,
  dock: "bottom",
  failures: [ "The recording hasn’t loaded. Its transcript is below.",
    "This recording won’t play here. Its transcript is below."
  ],
}
AssertionError: Point to the side where the transcript is
 generatedMessage: false,
     actual: "The recording hasn’t loaded. Its transcript is below.",
   expected: /\bbelow\b/,
   operator: "doesNotMatch",
       diff: "simple",
       code: "ERR_ASSERTION"
```

### [PARITY-31] `pine-relative.ts`

```sh
bun codex-out/parity/pine-relative.ts
```

Exit 1

```text
{
  mobile: false,
  text: "This links to “more examples.pdf”, a file beside the original that isn’t in Ore. Add it with ⌘O to read it here.",
  target: "⌘O",
}
{
  mobile: true,
  text: "This links to “more examples.pdf”, a file beside the original that isn’t in Ore. Add it from Add a link › Choose a file to read it here.",
  target: "Add a source › Choose a file",
}
AssertionError: Name the actual + sheet that offers Choose a file
 generatedMessage: false,
     actual: false,
   expected: true,
   operator: "==",
       diff: "simple",
       code: "ERR_ASSERTION"
```

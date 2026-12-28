// What the month library's person read about teaching in the last month (seed-month.ts). Every word was written
// for Ore; a study is named where a fact rests on one. `keys`: the lines he marked as Key points, each with the
// question it became. `day`: days ago he added it; `done`: days ago he finished it (or how far he is, 0 to 1).
import type { ItemType } from "../../../../packages/core/src/index.ts";

export interface MonthSource {
  id: string; title: string; author: string; type: ItemType; pic: string; day: number; done?: number; place?: number;
  body: string; keys?: { line: string; q: string; explain?: string[] }[]; keeps?: string[]; prequestions: string[]; recall?: string;
}

export const MONTH: MonthSource[] = [
  {
    id: "guess", title: "Prequestions: guess before you read", author: "Mara Lindqvist", type: "article", pic: "cards/plum", day: 32, done: 31,
    prequestions: ["What does a wrong guess do for the right answer?", "When does guessing first not help?"],
    body: `Ask people a question about something they have not learned yet and most of them will get it wrong. It looks like wasted time. It is one of the cheapest things a teacher can do.

## The experiment

In 2009 Lindsey Richland, Nate Kornell and Liche Kao gave students questions about a passage before they read it. The students got most of them wrong. Afterwards they remembered the answers to those questions better than students who had spent the same extra minutes reading.

A wrong guess is not a mistake to avoid. It is a gap with edges, and the answer has somewhere to land.

## What makes a good one

The question has to point at what is coming. A question about something the lesson never answers teaches nothing. It also has to be answerable in principle: a room that cannot even guess stops trying.

Pick a question about half the room could get partly right. Then give the answer soon, while they still care.

## Where it stops working

The gain is mostly on the thing you asked about. Guessing first does not make the rest of the lesson stick by itself, so spend the question on the idea that matters most.
`,
    keys: [
      { line: "A wrong guess is not a mistake to avoid. It is a gap with edges, and the answer has somewhere to land.", q: "Why does a wrong guess help the right answer stick?", explain: ["The guess opens a specific gap", "The answer lands in it", "Being wrong costs nothing if the answer follows"] },
      { line: "The gain is mostly on the thing you asked about.", q: "What does a prequestion improve memory for, and what does it not?" },
      { line: "Pick a question about half the room could get partly right.", q: "How hard should a prequestion be?" },
    ],
    keeps: ["A question about something the lesson never answers teaches nothing."],
    recall: "Guessing first helps even when you're wrong, because the answer has a place to go. It mostly helps the thing you asked about, so ask about the main idea. Not too hard or they give up. Answer it soon.",
  },
  {
    id: "wait", title: "Wait time: the pause that changes answers", author: "Priya Raman", type: "article", pic: "pause/ink", day: 28, done: 26,
    prequestions: ["How long do teachers usually wait after a question?", "Who starts talking when the pause gets longer?"],
    body: `Record yourself asking a class a question and time the silence after it. Most people are surprised twice: by how short it is, and by who speaks.

## One second

Mary Budd Rowe spent years timing classrooms. Teachers waited about one second after a question before they repeated it, rephrased it or answered it themselves.

## Three seconds

When teachers waited three seconds or more, answers got longer, more students offered one, and "I don't know" became rarer. Students who were usually quiet spoke more.

There are two pauses, and the second is easier to forget. The first comes after your question. The second comes after their answer, before you react. The second pause tells the student to keep going.

## Why it is hard

Three seconds feels much longer to the person standing up. Counting silently helps. So does looking at your notes, which gives you something to do and takes the pressure off the room.

Waiting is not useful after every question. For a fact they either know or don't, a long pause is only a long pause.
`,
    keys: [
      { line: "Teachers waited about one second after a question before they repeated it, rephrased it or answered it themselves.", q: "How long did Rowe find teachers wait after a question?" },
      { line: "When teachers waited three seconds or more, answers got longer, more students offered one, and \"I don't know\" became rarer.", q: "What changes when a teacher waits three seconds or more?" },
      { line: "The second pause tells the student to keep going.", q: "Where is the second pause, and what does it do?" },
    ],
    keeps: ["For a fact they either know or don't, a long pause is only a long pause."],
    recall: "Teachers wait one second. Three is enough to change who answers. There's a second pause after the answer. Not for plain facts.",
  },
  {
    id: "slots", title: "Teaching within four slots", author: "Elin Sato", type: "pdf", pic: "slots/ink", day: 25, done: 22,
    prequestions: ["How many new things can someone hold at once?", "Which kind of effort is worth keeping?"],
    body: `Everything new you say has to pass through a place that holds about four things at once. Teaching well is mostly a matter of what you leave out of it.

## About four

Nelson Cowan's 2001 review put the limit of working memory at around four chunks for adults. A chunk is whatever the learner already treats as one thing, which is why the same slide can be easy for you and impossible for them.

## Three kinds of load

John Sweller's cognitive load theory separates the load that comes from the idea itself, the load you add by presenting it badly, and the effort that goes into connecting it to what the learner knows.

You can't remove the first kind. You can break the idea into parts and teach them in order. The second kind is yours to remove: a word they don't know, a diagram with its labels in a separate list, a story that is interesting and beside the point.

Every slot spent on your presentation is a slot not spent on the idea.

## What to do on Monday

Put the label on the part it names. Say the new word only after they have met the thing. Take away the slide you talk over. Then use the space you freed to have them do something with the idea.
`,
    keys: [
      { line: "Every slot spent on your presentation is a slot not spent on the idea.", q: "Why does a cluttered slide cost learning, not only attention?", explain: ["Working memory holds about four things", "Clutter takes slots", "The idea gets what is left"] },
      { line: "A chunk is whatever the learner already treats as one thing, which is why the same slide can be easy for you and impossible for them.", q: "Why can one slide be easy for you and impossible for a beginner?" },
      { line: "Say the new word only after they have met the thing.", q: "When should you introduce a new term?" },
    ],
    keeps: ["Put the label on the part it names."],
    recall: "About four things at once. Some load is the idea, some is me. Mine is the one I can cut. Labels on the picture, new words after the thing.",
  },
  {
    id: "fade", title: "Fading: give them the last step first", author: "Dana Okoro", type: "article", pic: "steps/sand", day: 20, done: 18,
    prequestions: ["Which step of an example would you hand over first?", "When does an example start to hurt?"],
    body: `A worked example is the fastest way to start a beginner and one of the fastest ways to bore everyone else. Fading is how you get from one to the other without a jump.

## Hand over the end

Show the first example complete. In the second, leave out the last step and let them finish it. In the third, leave out the last two. Alexander Renkl and Robert Atkinson found that fading examples this way worked better than switching between full examples and full problems.

Starting from the end is what makes it safe: they reach the blank with everything they need already on the page.

## Knowing when to stop

The same help that speeds up a beginner slows down someone who no longer needs it. Kalyuga and Sweller called this the expertise reversal effect.

So watch the blanks, not the clock. When most of the room fills the last step without looking up, take away another.

## The common mistake

Teachers blank the step they find interesting. Blank the step the learner is ready for.
`,
    keys: [
      { line: "Starting from the end is what makes it safe: they reach the blank with everything they need already on the page.", q: "Why blank the last step of an example first?" },
      { line: "The same help that speeds up a beginner slows down someone who no longer needs it.", q: "What is the expertise reversal effect?" },
      { line: "When most of the room fills the last step without looking up, take away another.", q: "What tells you to fade another step?" },
    ],
    recall: "Full example, then blank the last step, then the last two. Watch the blanks not the clock. Too much help slows people who know it.",
  },
  {
    id: "exit", title: "One line before they leave", author: "Noor Haddad", type: "article", pic: "speech/clay", day: 15, done: 14,
    prequestions: ["What does \"Any questions?\" really find out?", "What should you do with thirty answers?"],
    body: `"Any questions?" finds out who is brave. If you want to know what landed, ask everyone for one line.

## The prompt decides the answer

"What did you learn?" gets you the title of the lesson back. A stem works better: "It turns out that…" or "I used to think…, now I think…". It asks for the thing that changed.

## Read three

You do not need to read them all in the room. Read three aloud without names: one that has it, one that nearly has it, and one with the mistake you expected. Then say what separates the second from the first.

An answer nobody reads is a test. An answer you read back is teaching.

## Then use it

Sort the pile into yes, nearly and no. The size of the middle pile decides how the next lesson opens. If you will not change anything whatever they write, don't ask.
`,
    keys: [
      { line: "An answer nobody reads is a test. An answer you read back is teaching.", q: "What turns an exit line from a test into teaching?" },
      { line: "The size of the middle pile decides how the next lesson opens.", q: "What do you do with the \"nearly\" pile?" },
    ],
    keeps: ["If you will not change anything whatever they write, don't ask."],
    recall: "Stem not \"what did you learn\". Read three out loud, no names. Middle pile decides the next opening.",
  },
  {
    id: "critique", title: "The critique: how studios talk about unfinished work", author: "Ines Carvalho", type: "pdf", pic: "page", day: 11, place: 0.42,
    prequestions: ["What do you say first about a rough draft?", "Who should speak before the maker does?"],
    body: `In a design studio people show work that is not finished, every week, to people who will say what is wrong with it. Most of them come to like it. That is not an accident of temperament. It is a format.

## What is it trying to do?

Ask what the piece is trying to do before you say whether it does it. The maker answers in one sentence. Everything said afterwards is measured against that sentence, not against the piece you would have made.

## Describe, then judge

The first round is only description. "My eye goes to the corner first." "I read the title twice." A description can't be argued with, and the maker often sees the problem before anyone names it.

## One next move

Hattie and Timperley's 2007 review found that feedback helps when it answers three questions: where am I going, how am I doing, and what next. A critique that stops at the second leaves the maker with a list of faults and nothing to do on Tuesday.

End with one next move, small enough to try before the next critique.

## When it goes wrong

Kluger and DeNisi's 1996 analysis found that more than a third of feedback made performance worse. It happened most when the feedback pulled attention to the person and away from the task.
`,
    keys: [{ line: "Ask what the piece is trying to do before you say whether it does it.", q: "What should you ask before judging unfinished work?" }],
  },
  {
    id: "cold", title: "Cold calling without the fear", author: "Sam Whitlock", type: "article", pic: "seats/ink", day: 6,
    prequestions: ["Does calling on quiet students make them quieter?", "What do you do first so nobody is ambushed?"],
    body: `If you only take raised hands you teach the same five people. If you call on names without warning, some of the others stop coming. There is a way between.

## Warn, then ask

Say at the start that you will ask people by name, and why. Then ask the question first, wait, and say the name last. Everyone has to think, because nobody knows yet whose turn it is.

## Give them something to read from

Have everyone write one line before you call on anyone. The person you name reads what they already wrote. Nobody is asked to invent an answer while thirty people watch.

## One student who answers everything

Thank them, and tell them privately that you will come to them last. Ask them to listen for what the others leave out. It is a harder job, and they will usually like it.
`,
  },
  {
    id: "backwards", title: "How to plan a lesson backwards", author: "Jonas Reiter", type: "epub", pic: "book", day: 9, place: 0.18,
    prequestions: ["What do you decide first, the activity or the check?"],
    body: `# Start at the end

Grant Wiggins and Jay McTighe called it backward design. Decide what a learner should be able to do at the end. Then decide what would convince you that they can. Only then choose what happens in the room.

Most plans run the other way. They start with an activity that worked last time and look for a goal that fits it.

# The check comes second

Write the check before the lesson. If you can't say what a good answer looks like, you are not ready to teach it.

A good check looks like the use. If they will have to explain this to a client, have them explain it.

# Then cut

With the end and the check written down, go through the activities and ask of each one what it does for the check. Most lessons lose a third here. They are better for it.
`,
    keys: [{ line: "If you can't say what a good answer looks like, you are not ready to teach it.", q: "What must you be able to say before you plan the lesson?" }],
  },
  {
    id: "silence", title: "Seating, silence and who gets to speak", author: "Tomas Berg", type: "article", pic: "eyes/moss", day: 3,
    prequestions: ["Why do the same three people answer?"],
    body: `Where people sit changes who talks. Move the chairs before you change the lesson.

## The front and the middle

In rows, most of the talking comes from the front and centre. In a circle it spreads out, and in small groups it spreads further. The people did not change.

## How long to leave a silence

A silence after a hard question can run ten seconds before it costs you anything, if people have something to do in it. Ask them to write. An empty silence feels like a trap after about five.

## Stand somewhere else

You look at the person who is speaking, and they speak to you. Walk to the far side of the room and the answer has to cross everyone else to reach you.
`,
  },
];

# Can Undo still lose part of an import?

On a disposable library, adding the same source from a skill could both bring it back from Archived and file it there. The iPhone undid only the restoration. A later filing on the Mac could disappear too. Undo now uses the saved source and lesson IDs and the skills each gained. An exercise that already had one of those skills keeps it. A failed batch reverses completed writes before the history offers another try.

## Which tests earn their place?

I put each fault below into `apps/desktop/src/import-actions.ts` separately, ran both import test files and the named journey, then restored the module. The tests were `import-actions.test.ts` and `course-add-undo.test.ts`.

| Fault introduced | Result in the 11 tests | Result on screen |
| --- | --- | --- |
| Skip the filing whenever the source came back from Archived | Four failed, including both devices' inbox paths | Adding text again on iPhone left Learning on the archived source [F555] |
| Skip restored lessons whenever the retry also added one | The new-lesson and partial-course cases failed [F718] | The Mac course toast journey passed. Its retry adds no new lessons [F576] |
| Hide the restoration from the message when the source was also filed | All passed | The Mac journey could no longer find the Undo button beside the promised message in Reader |

The course tests now call the shared operation directly. They used to extract a fragment of App.tsx as a string. The Mac course journey still checks the real toast buttons and another lesson archived between Undo and Redo. The phone journeys still check the keyboard, which page closes, and where the result appears. A partial list leaves the article being read open. A research result gets its Add button back while the question stays linked.

No journey was removed. The initial six journeys each reached code the other five missed in `e2e/overlap.ts` with Chromium coverage. That comparison only covers this group. The Mac launch check also exercises a shared file arriving from the inbox, which the phone reads through a different command. The regular screen runs use WebKit on the phone layout. No real library, device, cloud service or AI was needed.

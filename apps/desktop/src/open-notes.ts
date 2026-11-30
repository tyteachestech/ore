// Its own small file: the skills screen asks open notes to settle without loading the note editor.
/** Every note open now, each a call that saves it and puts its typing on the history. */
export const openNotes = new Set<() => Promise<unknown>>();
/** Before a change that takes an open note's home away (a skill deleted with its note open): the note's typing
 *  goes on the history now, under that change, and its save is sent; resolves when the saves have landed. Left to
 *  the note's close, "Edited the note" landed on top of "Deleted …", and ⌘Z tried to write a note of a skill that
 *  was gone, failed, and never reached the delete (real-use round 4). */
export const settleOpenNotes = (): Promise<unknown> => Promise.all([...openNotes].map((settle) => settle().catch(() => {})));

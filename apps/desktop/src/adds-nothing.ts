/** Whether every word of `passage` is already in `answer`, letter case, spacing and punctuation aside: Review leaves
 *  such a passage's words out under the answer and keeps its source (D-new-answer-leads). */
export const addsNothing = (passage: string, answer: string) => {
  const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const p = plain(passage);
  return p !== "" && ` ${plain(answer)} `.includes(` ${p} `);
};

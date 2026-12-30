# The mole's chat: Notion AI parity (2026-12-29)

Tyler: "the mole and the ai should mimic notion's ai exactly" (D492). This lists how Notion AI's chat behaves and where Ore's stands. Sources: Notion's help pages, read 2026-12-29 ([Notion Agent](https://www.notion.com/help/notion-agent), [get started](https://www.notion.com/help/guides/get-started-with-your-personal-agent-in-notion), [everything you can do](https://www.notion.com/help/guides/everything-you-can-do-with-notion-ai)), and Mobbin's screenshots of the Mac and iPhone apps. Not checked: Notion signed in, so hover states, timings and exact sizes are read off pictures.

| Notion AI | Ore | Checked by |
| --- | --- | --- |
| A round face button in the corner on every page | Same, at the bottom right (D494) | e2e "tutor mole: it sits at the bottom right" |
| Opens a floating chat in that corner | Same | e2e "tutor: ⌘J opens it" |
| "Switch chat mode" at the top: Sidebar (right) or Floating, remembered | Same | e2e "tutor: ⌘J opens it" |
| Header: face, chat title and ⌄ for past chats at the left; new chat, mode, close at the right (» in the sidebar) | Same; the face shows once there is a reply, since the greeting has it before | e2e "tutor: New chat" |
| Empty chat: the face in a circle, "How can I help you today?", rows to start from | Same, with Ore's starters | shots |
| His message in a grey bubble at the right, the reply as plain text | Same | shots |
| Copy and try again in a row under the reply | Same, for the newest; on hover for older ones | e2e "tutor stop and copy" |
| A round arrow down when the end is out of view | Same, while a reply is coming in below | e2e "tutor scroll" |
| Message box: context pills on top, the words, then + at the left and a round send at the right | Same | shots |
| The open page rides along as context, and × leaves it out | Same | e2e "tutor skill page" |
| Words selected on the page ride along | Same, including resized selections and reading starters | e2e "words he selects" and "a reading starter sends the passage as resized" |
| @ mentions a page | Same, sources and skills | e2e "tutor @" |
| + attaches files and images | Same, with Mention and Quiz me | e2e "tutor files" |
| Send turns into Stop while it writes | Same | e2e "tutor stop and copy" |
| iPhone: a full sheet, history at the left, the face in the middle, new chat at the right | **Gap.** The iPhone has no chat at all yet | none |

Left out on purpose: the model picker (Settings has it), thumbs up and down (nobody reads them), voice, and editing pages from the chat.

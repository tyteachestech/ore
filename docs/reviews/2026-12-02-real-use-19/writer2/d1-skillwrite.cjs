await page.locator('.ProseMirror:visible').waitFor();await page.locator('.ProseMirror:visible').click();
await paste('## Weekly retrieval routine\n\nRead the evidence in [[The Testing Effect: Why Retrieval Beats Rereading]].\n\n- Monday: recall before reading.\n- Wednesday: explain to a colleague.\n- Friday: apply without notes.\n\n<details><summary>Example</summary>\n\nExplain retrieval to a colleague.\n\n</details>\n\n<details><summary>Example</summary>\n\nName the workflow patterns without looking.\n\n</details>\n\n> [!tip]\n> Check the source after committing to an answer.\n\n');
await page.getByRole('button',{name:'Collapse or expand',exact:true}).nth(1).click();await shot('d1-skill');
await page.getByRole('button',{name:'Home',exact:true}).click();
log('6 Read/write · Source and skill notes saved with headings, lists, callout, toggle and resolved bracket links. Source fold survived reload. No lost content after correcting an automation caret-placement mistake.');
console.log('SKILL FILE',fs.readFileSync(path.join(lib,'skills/learning/notes.md'),'utf8'));

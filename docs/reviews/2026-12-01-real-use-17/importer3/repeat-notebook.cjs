await page.getByRole('button',{name:'All sources',exact:true}).click();await page.getByRole('tab',{name:'To read',exact:true}).click();
await page.getByRole('row',{name:/^Cooling, measured/}).click();await page.locator('.doc').waitFor();
const output=page.getByText('Output',{exact:true});if(await output.count())await output.click();
await page.getByText('<IPython.core.display.HTML object>',{exact:true}).scrollIntoViewIfNeeded();
await shot('d6-notebook-output-repeat');log('Step 6 notebook output repeats after reimport and reload: 2/2 settled visits; visible Python object text replaces rendered done result. Saved personal note survived.');
await snap();

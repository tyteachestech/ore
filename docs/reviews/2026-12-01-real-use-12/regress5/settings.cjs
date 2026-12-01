for(let i=1;i<=2;i++){
 await p.evaluate(()=>{window.__ORE_FAIL={};window.__ORE_SLOW={settings:2200}});
 await time('D1 Settings slow '+i,async()=>{await p.keyboard.press('Meta+,');await p.getByText('Loading your settings…',{exact:true}).waitFor();await shot('d1-settings-loading-'+i);await p.getByRole('tab',{name:'Review',exact:true}).click();await p.getByText('Minutes a day',{exact:true}).waitFor()});
 await p.keyboard.press('Escape');await p.evaluate(()=>{window.__ORE_SLOW={};window.__ORE_FAIL={settings:'Test: library temporarily unavailable'}});await p.keyboard.press('Meta+,');await p.getByRole('button',{name:'Try again',exact:true}).waitFor();await shot('d1-settings-error-'+i);
 await p.evaluate(()=>{window.__ORE_FAIL={};window.__ORE_SLOW={settings:1800}});await time('D1 Settings retry '+i,async()=>{await p.getByRole('button',{name:'Try again',exact:true}).click();await p.getByText('Minutes a day',{exact:true}).waitFor()});await p.keyboard.press('Escape');await p.evaluate(()=>window.__ORE_SLOW={});
 log('- Day 1 / Open settings: slow read and failed read '+i+' both explained; Try again recovered in place. See timings for injected waits.');
}

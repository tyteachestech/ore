h.save=()=>{
 fs.writeFileSync(out+'/daily.json',JSON.stringify(h.daily));
 const slim=commands.filter(c=>!['due','grade','settings','models'].includes(c.args[0])).map(c=>{let a=c.a;if(c.args[0]==='today')a={goal_minutes:a.goal_minutes,goal_ms:a.goal_ms,active_ms:a.active_ms,met:a.met,due:a.due,new_today:a.new_today,new_per_day:a.new_per_day,skills:a.skills?.filter(s=>s.skill==='learning').map(s=>({skill:s.skill,level:s.level,solid:s.solid,peak:s.peak}))};if(c.args[0]==='review')a={card:a.card,ts:a.ts,rating:a.rating,due_next:a.due_next,finishing:a.finishing};return {...c,a};});
 fs.writeFileSync(out+'/commands.json',JSON.stringify(slim));
};
delete require.cache[require.resolve('./audit.cjs')];Object.assign(audit,require('./audit.cjs'));

module.exports=async()=>{
 await p.clock.setSystemTime(new Date('2026-12-02T08:00:00-08:00'));await p.reload();await p.getByRole('button',{name:'Home',exact:true}).click();await step('Day 2 / Open: home usable',()=>p.getByRole('button',{name:'Start review',exact:true}).waitFor());await p.getByRole('button',{name:'Start review',exact:true}).click();await p.getByRole('button',{name:/Start review/}).last().click();await p.getByLabel('Your answer',{exact:true}).waitFor();console.log((await body()).slice(-900));
};

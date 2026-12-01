module.exports=async()=>{await p.getByRole('button',{name:'Not yet',exact:true}).click();await p.getByLabel('Your answer',{exact:true}).waitFor();console.log((await body()).slice(-1000));};

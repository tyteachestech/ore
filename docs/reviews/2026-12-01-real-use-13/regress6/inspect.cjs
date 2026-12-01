module.exports=async()=>{console.log(await body());console.log(await p.locator('button').evaluateAll(es=>es.map(e=>({text:e.textContent,label:e.getAttribute('aria-label'),title:e.title}))))};

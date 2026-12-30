import {text,DEFAULT_STYLE,toScene} from "../../apps/desktop/src/draw/model"
const scenes=["Earlier","Current"].map((word)=>({rev:word,scene:toScene([text({x:50,y:20},word,DEFAULT_STYLE)],null)}))
await Bun.write(import.meta.dir+"/scenes.json",JSON.stringify(scenes))

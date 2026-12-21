// Only specialize plain trees. Shared references, cycles, sparse arrays,
// Maps and other structured values stay on the browser's native clone path.
function snapshotReader(state,lazy=false){
  let image
  const seen=new WeakSet()
  function plain(x,depth){
    if(!x||typeof x!=='object')return true
    if(depth>64||seen.has(x))return false
    seen.add(x)
    if(Array.isArray(x)){
      if(Object.keys(x).length!==x.length)return false
      for(let i=0;i<x.length;i++)if(!Object.hasOwn(x,i)||!plain(x[i],depth+1))return false
    }else{
      if(Object.getPrototypeOf(x)!==Object.prototype)return false
      for(const k in x)if(k==='__proto__'||!Object.hasOwn(x,k)||!plain(x[k],depth+1))return false
    }
    return true
  }
  function copy(x){
    if(!x||typeof x!=='object')return x
    if(Array.isArray(x)){
      const a=new Array(x.length)
      for(let i=0;i<x.length;i++)a[i]=copy(x[i])
      return a
    }
    const obj={}
    for(const k in x)obj[k]=copy(x[k])
    return obj
  }
  // Validate once and use the same copier to take the initial snapshot.
  // A failed clone falls back to a full reload in the caller.
  const clone=plain(state,0)?copy:structuredClone
  try{image=clone(state)}catch{return null}
  // Defer large independent branches until the game actually reads them.
  // Only plain trees qualify. First access installs an ordinary private copy.
  if(lazy&&clone===copy&&Object.isExtensible(state)){
    const descriptors=Object.create(null), hot=Object.create(null)
    for(const key of Object.keys(image)){
      const value=image[key]
      if(!value||typeof value!=='object'||['adv','mons','eventTeams','items','stats','buffs'].includes(key)){
        hot[key]=value
        continue
      }
      const install=v=>{
        Object.defineProperty(state,key,{enumerable:true,configurable:true,writable:true,value:v})
        return v
      }
      descriptors[key]={enumerable:true,configurable:true,get:()=>install(copy(value)),set:install}
    }
    return ()=>{
      for(const k of Object.keys(state))if(!Object.hasOwn(image,k))delete state[k]
      Object.assign(state,copy(hot))
      Object.defineProperties(state,descriptors)
    }
  }
  return ()=>{
    for(const k of Object.keys(state))if(!Object.hasOwn(image,k))delete state[k]
    Object.assign(state,clone(image))
  }
}

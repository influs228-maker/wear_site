export const kindOrder=['top','dress','bottom','outer','shoes','bag','accessory','unknown'];
export const signature=ids=>[...ids].sort().join('|');
export const newId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
function colorPair(a,b){
  if(!a||!b)return 0;
  const max=v=>Math.max(...v),min=v=>Math.min(...v);
  const neutral=v=>max(v)-min(v)<42||max(v)<80||min(v)>192;
  return neutral(a)||neutral(b)?2:Math.hypot(...a.map((v,i)=>v-b[i]))<100?1:0;
}
// Every result contains only existing wardrobe IDs. Internal kinds never require a form.
export function makeLooks(items,{limit=4,previous=[],random=Math.random,forceMix=false}={}){
  const pool=items.filter((x,i,a)=>a.findIndex(y=>y.id===x.id)===i);
  if(pool.length<2)return{looks:[],mode:'mix'};
  const groups=Object.fromEntries(kindOrder.map(k=>[k,pool.filter(x=>x.kind===k)]));
  const guided=!forceMix&&!!(groups.dress.length||(groups.top.length&&groups.bottom.length));
  const pick=a=>a[Math.min(a.length-1,Math.floor(random()*a.length))];
  const candidates=new Map(),old=new Set(previous);
  for(let n=0;n<800;n++){
    let selected=[];
    if(guided){
      if(groups.dress.length&&(!groups.top.length||!groups.bottom.length||random()<.3))selected.push(pick(groups.dress));
      else selected.push(pick(groups.top),pick(groups.bottom));
      if(groups.shoes.length)selected.push(pick(groups.shoes));
      if(groups.outer.length&&random()<.5)selected.push(pick(groups.outer));
      if(groups.bag.length&&random()<.5)selected.push(pick(groups.bag));
      if(groups.accessory.length&&random()<.3)selected.push(pick(groups.accessory));
      // A single dress alone is not a combination. Include an available complement.
      if(selected.length===1){const extra=pool.filter(x=>['shoes','outer','bag','accessory','unknown'].includes(x.kind||'unknown'));if(extra.length)selected.push(pick(extra));else continue;}
    }else{
      const shuffled=[...pool];
      for(let i=shuffled.length-1;i>0;i--){const j=Math.min(i,Math.floor(random()*(i+1)));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
      const count=Math.min(pool.length,pool.length>=3&&random()<.7?3:2);
      selected=shuffled.slice(0,count);
    }
    selected.sort((a,b)=>kindOrder.indexOf(a.kind||'unknown')-kindOrder.indexOf(b.kind||'unknown'));
    const ids=selected.map(x=>x.id),key=signature(ids);
    if(candidates.has(key))continue;
    let score=random()*5+(old.has(key)?-20:0);
    for(let i=0;i<selected.length;i++)for(let j=i+1;j<selected.length;j++)score+=colorPair(selected[i].rgb,selected[j].rgb);
    candidates.set(key,{ids,key,score,mode:guided?'guided':'mix'});
  }
  if(!candidates.size&&guided)return makeLooks(pool,{limit,previous,random,forceMix:true});
  return{looks:[...candidates.values()].sort((a,b)=>b.score-a.score).slice(0,limit),mode:guided?'guided':'mix'};
}

export function mapScores(scores){
  const sorted=[...scores].sort((a,b)=>b.score-a.score);
  if(!sorted.length||sorted[0].kind==='unknown'||sorted[0].score<.24)return{kind:'unknown',confidence:sorted[0]?.score||0};
  return{kind:sorted[0].kind,confidence:sorted[0].score};
}

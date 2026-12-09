// Loaded only after the visitor requests a look. Photos never leave this worker.
import{mapScores}from'./engine.js';
let statePromise;
const labels=[
  ['top','a photo of a single t-shirt, shirt, blouse, sweater or hoodie'],
  ['bottom','a photo of a pair of pants, jeans, shorts or a skirt'],
  ['dress','a photo of a dress or a one-piece jumpsuit'],
  ['outer','a photo of a coat, jacket, blazer or cardigan'],
  ['shoes','a photo of shoes, sneakers, boots or sandals'],
  ['bag','a photo of a handbag, bag or backpack'],
  ['accessory','a photo of a hat, scarf, belt or jewelry'],
  ['unknown','a photo of a person in a complete outfit, a room or an unrelated object']
];
async function load(){
  const T=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
  T.env.allowLocalModels=false;
  T.env.useBrowserCache=true;
  T.env.backends.onnx.wasm.numThreads=1;
  const model='Xenova/mobileclip_s0';
  const progress_callback=p=>{if(p.status==='progress')self.postMessage({type:'progress',file:p.file,progress:p.progress});};
  const tokenizer=await T.AutoTokenizer.from_pretrained(model,{progress_callback});
  const textModel=await T.CLIPTextModelWithProjection.from_pretrained(model,{dtype:'q8',device:'wasm',progress_callback});
  const processor=await T.AutoProcessor.from_pretrained(model,{progress_callback});
  const visionModel=await T.CLIPVisionModelWithProjection.from_pretrained(model,{dtype:'q8',device:'wasm',progress_callback});
  const tokenized=tokenizer(labels.map(x=>x[1]),{padding:'max_length',truncation:true});
  const {text_embeds}=await textModel(tokenized);
  const vectors=text_embeds.normalize().tolist();
  await textModel.dispose();
  return{T,processor,visionModel,vectors};
}
self.onmessage=async({data})=>{
  const{id,type,image}=data;
  try{
    if(!statePromise)statePromise=load().catch(error=>{statePromise=null;throw error;});
    const state=await statePromise;
    if(type==='init'){self.postMessage({id,type:'ready'});return;}
    const raw=await state.T.RawImage.read(image);
    const inputs=await state.processor(raw);
    const{image_embeds}=await state.visionModel(inputs);
    const imageVector=image_embeds.normalize().tolist()[0];
    const logits=state.vectors.map(v=>100*v.reduce((sum,n,i)=>sum+n*imageVector[i],0));
    const max=Math.max(...logits),exp=logits.map(x=>Math.exp(x-max)),sum=exp.reduce((a,b)=>a+b,0);
    const prediction=mapScores(exp.map((v,i)=>({kind:labels[i][0],score:v/sum})));
    self.postMessage({id,type:'result',...prediction});
  }catch(error){self.postMessage({id,type:'error',message:String(error.message||error)});}
};

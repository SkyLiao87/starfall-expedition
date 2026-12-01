import {GLTFLoader} from './vendor/GLTFLoader.js';

// Publication supplies content-addressed, lossless packs. Source/offline builds
// and browsers without native gzip decoding retain the original GLB path.
export async function loadModel(url){
 const pack=typeof STARFALL_MODEL_PACKS!=='undefined'&&STARFALL_MODEL_PACKS[url.split('?')[0]];
 const loader=new GLTFLoader();
 if(!pack||typeof DecompressionStream==='undefined')return loader.loadAsync(url);
 const response=await fetch(pack);
 if(!response.ok)throw new Error(`Model request failed: ${response.status}`);
 const bytes=new Uint8Array(await response.arrayBuffer());
 // Some hosts already decode Content-Encoding; never decompress those twice.
 const data=bytes[0]===0x1f&&bytes[1]===0x8b?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():bytes.buffer;
 return loader.parseAsync(data,'');
}

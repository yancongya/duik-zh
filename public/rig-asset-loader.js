// Only the landing Hero starts work early; the workbench and retries load normally.
let landingLoad, claimed=false;
const isLandingRig=url=>url.pathname.endsWith('/riglab-project/rig.json')&&!url.search&&!url.hash;
export function rigAssetURL(src,manifestURL){
  const url=new URL(src,manifestURL);
  if(url.origin!==location.origin)throw Error('角色资源必须同源');
  return url.href;
}
export async function loadRigManifest(url,signal){
  if(url.origin!==location.origin)throw Error('绑定素材必须从当前站点本地加载');
  const response=await fetch(url,{cache:'no-store',signal});
  if(!response.ok)throw Error('绑定数据加载失败 HTTP '+response.status);
  const rig=await response.json();
  if(rig.profile!=='upper-body-2d-v1')throw Error('Unsupported rig profile');
  return rig;
}
export function loadRigImage(src,signal){
  return new Promise((resolve,reject)=>{
    const image=new Image();
    const tidy=()=>{image.onload=null;image.onerror=null;signal?.removeEventListener('abort',cancel);};
    const cancel=()=>{tidy();image.removeAttribute('src');reject(new DOMException('Rig loading cancelled','AbortError'));};
    image.onload=()=>{tidy();resolve(image);};
    image.onerror=()=>{tidy();reject(new Error('图片加载失败：'+src));};
    if(signal?.aborted){cancel();return;}
    signal?.addEventListener('abort',cancel,{once:true});
    image.src=src;
  });
}
export function primeLandingRig(url,reportProgress=()=>{}){
  if(!isLandingRig(url)||claimed||landingLoad)return;
  const assets=new Map(),controller=new AbortController();
  const manifest=loadRigManifest(url,controller.signal).then(rig=>{
    reportProgress();
    const textures=[...rig.parts,...rig.eyeSupports,rig.faceSupport].map(part=>rigAssetURL(part.src,url));
    for(const src of new Set(textures)){
      const image=loadRigImage(src,controller.signal).then(value=>{reportProgress();return value;});
      image.catch(()=>{}); // owner may not have hydrated yet
      assets.set(src,image);
    }
    return rig;
  });
  manifest.catch(()=>{});
  landingLoad={url:url.href,manifest,assets,abort:()=>controller.abort()};
}
export function takeLandingRig(url){
  if(!isLandingRig(url))return;
  claimed=true;
  if(landingLoad?.url!==url.href)return;
  const load=landingLoad;
  landingLoad=undefined;
  return load;
}

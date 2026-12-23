// 렌더러와 후처리(빛 번짐, 필름 입자, 비네트)
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function buildRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.autoClear = false;

  let composer, bloom, fin, cam, bgCam;
  function init(bgScene, bgCam_, scene, cam_) {
  cam = cam_; bgCam = bgCam_;
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  const bgPass = new RenderPass(bgScene, bgCam);
  const mainPass = new RenderPass(scene, cam); mainPass.clear = false; mainPass.clearDepth = true;
  bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.28, 0.55, 1.6);
  const out = new OutputPass();
  fin = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFade: { value: 0 }, uGrain: { value: 0.045 }, uVig: { value: 0.32 }, uAsp: { value: 16 / 9 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uFade,uGrain,uVig,uAsp; varying vec2 vUv;
      float h(vec2 p){ p=fract(p*vec2(443.897,441.423)); p+=dot(p,p.yx+19.19); return fract((p.x+p.y)*p.x); }
      void main(){
        vec2 c=vUv-.5; float r2=dot(c*vec2(1.,1./uAsp)*1.9,c*vec2(1.,1./uAsp)*1.9);
        // 렌즈 가장자리의 아주 약한 색 어긋남
        vec2 off=c*r2*0.0035;
        vec3 col=vec3(texture2D(tDiffuse,vUv+off).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-off).b);
        col*=1.-uVig*smoothstep(0.25,1.25,r2);
        float g=h(vUv*vec2(1920.,1080.)+fract(uTime*7.13)*91.7)-.5;
        float lum=dot(col,vec3(.3,.59,.11));
        col+=g*uGrain*(1.-lum*0.6);
        col*=1.-uFade;
        gl_FragColor=vec4(col,1.);
      }`,
  });
  composer.addPass(bgPass); composer.addPass(mainPass); composer.addPass(bloom); composer.addPass(out); composer.addPass(fin);
  api.composer = composer; api.bloom = bloom; api.fin = fin;
  }

  function resize(w, h, dpr) {
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr); composer.setSize(w, h);
    fin.uniforms.uAsp.value = w / h;
    cam.aspect = bgCam.aspect = w / h; cam.updateProjectionMatrix(); bgCam.updateProjectionMatrix();
  }
  const api = { renderer, init, resize };
  return api;
}

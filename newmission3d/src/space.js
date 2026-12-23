// 우주 배경: 별, 해, 지구, 그리고 금속 반사에 쓰는 환경맵
import * as THREE from 'three';
import { rng, canvasTex } from './util.js';

export function buildSpace(renderer) {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.01, 400);
  const loader = new THREE.TextureLoader();
  const tex = (f, srgb = true) => { const t = loader.load('tex/' + f); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; return t; };

  // ── 별
  const N = 9000, r = rng(7);
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), siz = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let x, y, z, l;
    do { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; l = x * x + y * y + z * z; } while (l > 1 || l < 0.01);
    // 은하수 띠 쪽으로 조금 몰리게
    if (i % 3 === 0) { y *= 0.22; const a = 0.5; const y2 = y * Math.cos(a) - z * Math.sin(a), z2 = y * Math.sin(a) + z * Math.cos(a); y = y2; z = z2; }
    l = Math.sqrt(x * x + y * y + z * z);
    pos[i * 3] = (x / l) * 200; pos[i * 3 + 1] = (y / l) * 200; pos[i * 3 + 2] = (z / l) * 200;
    const m = Math.pow(r(), 7);
    siz[i] = 0.7 + m * 2.6;
    const b = 0.25 + m * 1.6 + r() * 0.2, tcol = r();
    col[i * 3] = b * (tcol < 0.2 ? 1.0 : 0.92); col[i * 3 + 1] = b * 0.93; col[i * 3 + 2] = b * (tcol > 0.75 ? 1.0 : 0.88);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  sg.setAttribute('size', new THREE.BufferAttribute(siz, 1));
  const starMat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 1 }, uGain: { value: 1 } },
    vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; uniform float uScale;
      void main(){ vC=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=size*uScale; }`,
    fragmentShader: `varying vec3 vC; uniform float uGain;
      void main(){ vec2 p=gl_PointCoord-.5; float d=length(p); float a=smoothstep(.5,.05,d); gl_FragColor=vec4(vC*uGain*a,1.); }`,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true,
  });
  const stars = new THREE.Points(sg, starMat); stars.frustumCulled = false; stars.renderOrder = -10;
  scene.add(stars);

  // ── 해
  const sunTex = canvasTex(512, 512, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.035, 'rgba(255,255,255,1)');
    gr.addColorStop(0.06, 'rgba(255,240,215,0.55)'); gr.addColorStop(0.16, 'rgba(255,220,180,0.13)');
    gr.addColorStop(0.45, 'rgba(255,200,150,0.025)'); gr.addColorStop(1, 'rgba(255,190,140,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
    // 가는 빛줄기
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      g.save(); g.translate(w / 2, w / 2); g.rotate((i * Math.PI) / 6 + 0.2);
      const lg = g.createLinearGradient(-w / 2, 0, w / 2, 0);
      lg.addColorStop(0, 'rgba(255,230,200,0)'); lg.addColorStop(0.5, 'rgba(255,240,220,0.22)'); lg.addColorStop(1, 'rgba(255,230,200,0)');
      g.fillStyle = lg; g.fillRect(-w / 2, -1.2, w, 2.4); g.restore();
    }
  });
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, color: new THREE.Color(60, 56, 50), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  sun.scale.setScalar(46); scene.add(sun);

  // ── 지구
  const uE = {
    tDay: { value: tex('earth_atmos_2048.jpg') }, tNight: { value: tex('earth_lights.jpg') },
    tCloud: { value: tex('earth_clouds.jpg', false) }, tSpec: { value: tex('earth_specular_2048.jpg', false) },
    sunDir: { value: new THREE.Vector3(1, 0, 0) }, cloudShift: { value: 0 }, uGain: { value: 1 },
  };
  const earthMat = new THREE.ShaderMaterial({
    uniforms: uE,
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 wp=modelMatrix*vec4(position,1.); vP=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `uniform sampler2D tDay,tNight,tCloud,tSpec; uniform vec3 sunDir; uniform float cloudShift,uGain;
      varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){
        vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vP);
        float d=dot(N,sunDir); float day=smoothstep(-0.06,0.22,d);
        vec3 alb=texture2D(tDay,vUv).rgb;
        vec2 cu=vUv+vec2(cloudShift,0.);
        float c=smoothstep(0.05,0.85,texture2D(tCloud,cu).r);
        float csh=smoothstep(0.05,0.85,texture2D(tCloud,cu-vec2(0.004,0.002)).r);
        float spec=texture2D(tSpec,vUv).r;
        vec3 H=normalize(sunDir+V+vec3(1e-4));
        float sp=pow(max(dot(N,H),0.),70.)*spec*(1.-c)*step(0.02,d);
        float lit=max(d,0.);
        vec3 surf=alb*lit*(1.-csh*0.35);
        surf=mix(surf,vec3(1.)*lit*1.08,c*0.92);
        surf+=vec3(1.,.93,.8)*sp*1.3*day;
        float tw=smoothstep(-0.14,0.0,d)*(1.-smoothstep(0.0,0.28,d));
        surf+=(alb*0.3+c*0.35)*vec3(1.,.42,.16)*tw*0.55;
        vec3 night=texture2D(tNight,vUv).rgb; night=pow(night,vec3(1.4))*vec3(1.,.8,.5)*0.55*(1.-day)*(1.-c*.75);
        float rim=pow(1.-max(dot(N,V),0.),2.8);
        vec3 atm=vec3(.25,.5,1.)*rim*(0.04+1.1*smoothstep(-0.12,0.4,d));
        gl_FragColor=vec4((surf*1.9+night+atm)*uGain,1.);
      }`,
  });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 100), earthMat);
  const earthPivot = new THREE.Group(); earthPivot.add(earth); scene.add(earthPivot);
  const uA = { sunDir: uE.sunDir, center: { value: new THREE.Vector3() }, uGain: uE.uGain, uThin: { value: 0.014 } };
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.09, 96, 64), new THREE.ShaderMaterial({
    uniforms: uA, side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vP; void main(){ vec4 wp=modelMatrix*vec4(position,1.); vP=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `uniform vec3 sunDir,center; uniform float uGain,uThin; varying vec3 vP;
      void main(){
        vec3 dir=normalize(vP-cameraPosition); vec3 oc=center-cameraPosition; float tca=dot(oc,dir);
        float b=sqrt(max(dot(oc,oc)-tca*tca,0.));
        float g=exp(-max(b-1.,0.)/uThin);
        vec3 n=normalize(cameraPosition+dir*tca-center); float d=dot(n,sunDir);
        float lit=smoothstep(-0.30,0.12,d);
        vec3 colr=mix(vec3(1.,.22,.05),vec3(.32,.58,1.),smoothstep(-0.12,0.22,d));
        float fs=pow(max(dot(dir,sunDir),0.),10.);
        float I=g*(lit*1.3+fs*lit*5.0);
        gl_FragColor=vec4(colr*I*uGain,1.);
      }`,
  }));
  earthPivot.add(atmo);

  // ── 금속이 비추는 주변(환경맵): 실제 배경(지구·해·별)을 여섯 방향으로 찍어 쓴다
  const pmrem = new THREE.PMREMGenerator(renderer);
  const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(0.01, 400, cubeRT);
  const fillSky = new THREE.Mesh(new THREE.SphereGeometry(350, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.043, 0.034), side: THREE.BackSide, depthWrite: false }));
  fillSky.visible = false; fillSky.renderOrder = -20; scene.add(fillSky);
  let envRT = null, envKey = '';
  function spaceEnv(key) {
    if (key === envKey && envRT) return envRT.texture;
    envKey = key;
    const c0 = sun.material.color.clone(), s0 = sun.scale.x;
    sun.material.color.setRGB(34, 32, 29); sun.scale.setScalar(s0 * 2.2); fillSky.visible = true;
    const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
    cubeCam.position.set(0, 0, 0); cubeCam.update(renderer, scene);
    renderer.toneMapping = tm; renderer.setRenderTarget(null);
    sun.material.color.copy(c0); sun.scale.setScalar(s0); fillSky.visible = false;
    const old = envRT; envRT = pmrem.fromCubemap(cubeRT.texture); if (old) old.dispose();
    return envRT.texture;
  }

  const api = {
    scene, cam, stars, starMat, sun, earth, earthPivot, atmo, uE, uA, spaceEnv, pmrem,
    // sunDir, earthDir: 세계 좌표의 단위 벡터. dist: 지구 반지름 단위 거리
    set(sunDir, earthDir, dist, spin, gain = 1, starGain = 1) {
      uE.sunDir.value.copy(sunDir);
      earthPivot.position.copy(earthDir).multiplyScalar(dist);
      uA.center.value.copy(earthPivot.position);
      earth.rotation.set(0.35, spin, 0.1);
      sun.position.copy(sunDir).multiplyScalar(300);
      uE.uGain.value = gain; starMat.uniforms.uGain.value = starGain;
    },
  };
  return api;
}

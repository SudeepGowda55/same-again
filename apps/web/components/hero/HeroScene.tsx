"use client";
/* eslint-disable react-hooks/immutability, react-hooks/purity -- R3F mutates refs/materials inside useFrame by design */

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { MeshReflectorMaterial, PerformanceMonitor, RoundedBox } from "@react-three/drei";
import { Bloom, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { hero, SIM_CALL } from "@/lib/heroStore";
import { ticketTexture } from "./ticketTexture";

const CYCLE = 10;
const PRINTER = new THREE.Vector3(-3.55, 0, 0.1);
const SLOT_Y = 0.92;
const ORB = new THREE.Vector3(-6.3, 1.75, 0.4);
const RAIL_Y = 3.15;
const TICKET_W = 0.9, TICKET_H = 1.45;
const RAIL_X0 = -2.55, RAIL_DX = 1.12, RAIL_COUNT = 6;
const ease = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));
const seg = (t: number, a: number, b: number) => ease((t - a) / (b - a));

const FAKE_ORDERS: { lines: [string, string][]; total: string; vat: string; ref: string }[] = [
  { lines: [["1x Beef shawarma meal", "27.00"], ["1x Ayran", "4.00"]], total: "31.00", vat: "4.04", ref: "1036" },
  { lines: [["2x Falafel wrap", "22.00"], ["   + Spicy x2", "0.00"], ["1x Hummus", "10.00"]], total: "32.00", vat: "4.17", ref: "1037" },
  { lines: [["1x Fattoush", "15.00"], ["1x Lemon mint", "12.00"]], total: "27.00", vat: "3.52", ref: "1038" },
  { lines: [["3x Chicken shawarma", "42.00"], ["1x Fries", "8.00"]], total: "50.00", vat: "6.52", ref: "1039" },
  { lines: [["1x Kunafa", "18.00"], ["2x Water", "4.00"]], total: "22.00", vat: "2.87", ref: "1040" },
  { lines: [["1x Mutabbal", "11.00"], ["1x Beef shawarma", "17.00"]], total: "28.00", vat: "3.65", ref: "1041" },
];

// Phase within one fake call (seconds): talk 0-3.6, print 3.6-5.6, hop to
// the rail 5.6-6.8, stamp 6.8-7.6, rail slides 7.6-8.8.
function phaseNow(clock: number) {
  if (hero.scroll > 0.001) return Math.min(hero.scroll * 9.2, 9.2);
  return clock % CYCLE;
}

function Env() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.4;
    return () => { env.dispose(); pm.dispose(); };
  }, [gl, scene]);
  return null;
}

function Backdrop() {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float uTime;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*n(p); p*=2.03; a*=.5; } return v; }
      void main(){
        vec2 uv = vUv;
        vec3 top = vec3(0.060,0.0015,0.007), mid = vec3(0.17,0.006,0.024), low = vec3(0.02,0.0007,0.004);
        vec3 col = mix(low, mid, smoothstep(0.0, 0.55, uv.y));
        col = mix(col, top, smoothstep(0.55, 1.0, uv.y));
        // heat-lamp glow and rising steam
        float lamp = exp(-pow((uv.x-0.62)*2.4, 2.0) - pow((uv.y-0.92)*3.0, 2.0));
        col += vec3(1.0,0.45,0.08) * lamp * 0.07;
        float steam = fbm(vec2(uv.x*3.0, uv.y*2.0 - uTime*0.06)) * smoothstep(0.15, 0.7, uv.y) * smoothstep(1.0, 0.6, uv.y);
        col += vec3(1.0,0.6,0.65) * pow(steam, 3.0) * 0.06;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  }), []);
  useFrame((_, dt) => { mat.uniforms.uTime.value += dt; });
  return <mesh position={[0, 4, -9]} scale={[44, 22, 1]} material={mat}><planeGeometry /></mesh>;
}

// Voice: particles stream from the caller's ring into the printer slot,
// displaced by a speech-like envelope while someone is talking.
function Voice() {
  const N = 5200;
  const { geo, mat } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const seed = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) { seed[i * 4] = Math.random(); seed[i * 4 + 1] = Math.random() * 2 - 1; seed[i * 4 + 2] = Math.random() * 2 - 1; seed[i * 4 + 3] = Math.random(); }
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uTalk: { value: 0 }, uFeed: { value: 0 }, uA: { value: ORB }, uB: { value: new THREE.Vector3(PRINTER.x, SLOT_Y + 0.02, PRINTER.z) }, uPix: { value: 1 } },
      vertexShader: `
        attribute vec4 aSeed; uniform float uTime, uTalk, uFeed, uPix; uniform vec3 uA, uB; varying float vA; varying float vT;
        vec3 bez(vec3 a, vec3 c, vec3 b, float t){ return mix(mix(a,c,t), mix(c,b,t), t); }
        void main(){
          float speed = 0.16 + uFeed*0.35;
          float t = fract(aSeed.x + uTime*speed*(0.7+aSeed.w*0.6));
          vec3 ctrl = vec3((uA.x+uB.x)*0.5, 3.0, 0.6);
          vec3 p = bez(uA, ctrl, uB, t);
          float env = uTalk * (0.55 + 0.45*sin(uTime*7.0 + t*9.0)) * sin(3.14159*t);
          float wave = sin(t*38.0 - uTime*9.0) * env * 0.42;
          p.y += wave + aSeed.y*0.05*(1.0+env*3.0);
          p.z += aSeed.z*0.12*(0.4+env*2.0);
          p.x += aSeed.z*0.04;
          vT = t; vA = (0.25 + env*0.9) * smoothstep(0.0,0.06,t) * smoothstep(1.0,0.9,t);
          vec4 mv = modelViewMatrix * vec4(p,1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (1.4 + aSeed.w*2.4 + env*3.0) * uPix * (16.0 / -mv.z);
        }`,
      fragmentShader: `
        varying float vA; varying float vT;
        void main(){ vec2 d = gl_PointCoord-0.5; float r = dot(d,d); if(r>0.25) discard;
          vec3 c = mix(vec3(1.0,0.72,0.2), vec3(1.0,0.86,0.55), vT);
          gl_FragColor = vec4(c*1.25, vA*0.8*(1.0-r*4.0)); }`,
    });
    return { geo: g, mat: m };
  }, []);
  const { gl } = useThree();
  useFrame((state, dt) => {
    const ph = phaseNow(state.clock.elapsedTime);
    const talking = ph < 3.6 ? 1 : ph < 4.2 ? 1 - (ph - 3.6) / 0.6 : 0;
    mat.uniforms.uTime.value += dt;
    mat.uniforms.uTalk.value += (talking - mat.uniforms.uTalk.value) * 0.08;
    mat.uniforms.uFeed.value += ((ph > 3.4 && ph < 5.6 ? 1 : 0) - mat.uniforms.uFeed.value) * 0.06;
    mat.uniforms.uPix.value = gl.getPixelRatio();
  });
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

function CallerRing() {
  const core = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  useFrame((state) => {
    const ph = phaseNow(state.clock.elapsedTime);
    const talk = ph < 3.6 ? 0.6 + 0.4 * Math.abs(Math.sin(state.clock.elapsedTime * 6.3)) : 0.25;
    if (core.current) (core.current.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.2 + talk * 2.5;
    if (light.current) light.current.intensity = 1 + talk * 3;
  });
  return (
    <group position={ORB}>
      <mesh rotation={[0, 0.5, 0]}>
        <torusGeometry args={[0.55, 0.07, 32, 96]} />
        <meshPhysicalMaterial color="#ffe3ea" metalness={0.1} roughness={0.05} transmission={0.9} thickness={0.4} ior={1.45} clearcoat={1} />
      </mesh>
      <mesh rotation={[0, 0.5, 0]}>
        <torusGeometry args={[0.72, 0.012, 16, 96]} />
        <meshStandardMaterial color="#c9c3c5" metalness={1} roughness={0.15} />
      </mesh>
      <mesh ref={core}>
        <sphereGeometry args={[0.2, 48, 48]} />
        <meshStandardMaterial color="#ffb21a" emissive="#ffb21a" emissiveIntensity={3} roughness={0.3} />
      </mesh>
      <pointLight ref={light} color="#ffb21a" distance={5} decay={2} />
    </group>
  );
}

function Printer() {
  const slot = useRef<THREE.MeshStandardMaterial>(null);
  useFrame((state) => {
    const ph = phaseNow(state.clock.elapsedTime);
    const on = ph > 3.4 && ph < 5.8 ? 1 : 0.15;
    if (slot.current) slot.current.emissiveIntensity += (on * 5 - slot.current.emissiveIntensity) * 0.1;
  });
  return (
    <group position={PRINTER}>
      <RoundedBox args={[1.5, 0.82, 1.15]} radius={0.09} smoothness={5} position={[0, 0.41, 0]}>
        <meshPhysicalMaterial color="#1b1416" metalness={0.75} roughness={0.32} clearcoat={0.6} clearcoatRoughness={0.25} />
      </RoundedBox>
      <RoundedBox args={[1.56, 0.06, 1.21]} radius={0.025} smoothness={3} position={[0, 0.83, 0]}>
        <meshStandardMaterial color="#d9d4d6" metalness={1} roughness={0.18} />
      </RoundedBox>
      <mesh position={[0, 0.87, 0.02]}>
        <boxGeometry args={[1.02, 0.03, 0.06]} />
        <meshStandardMaterial ref={slot} color="#ffb21a" emissive="#ffb21a" emissiveIntensity={1} />
      </mesh>
      <mesh position={[0.52, 0.45, 0.58]}>
        <circleGeometry args={[0.05, 24]} />
        <meshStandardMaterial color="#3ee6a8" emissive="#3ee6a8" emissiveIntensity={3} />
      </mesh>
      {[-0.55, 0.55].map((x) => (
        <mesh key={x} position={[x, 0.02, 0.45]}><cylinderGeometry args={[0.07, 0.08, 0.04, 24]} /><meshStandardMaterial color="#0b0809" metalness={0.4} roughness={0.6} /></mesh>
      ))}
    </group>
  );
}

function Rail() {
  const balls = useMemo(() => Array.from({ length: 34 }, (_, i) => -5.2 + i * 0.32), []);
  return (
    <group position={[0, RAIL_Y, 0]}>
      <RoundedBox args={[11.4, 0.16, 0.22]} radius={0.05} smoothness={4}>
        <meshStandardMaterial color="#e6e2e3" metalness={1} roughness={0.12} />
      </RoundedBox>
      <mesh position={[0, -0.09, 0.0]}>
        <boxGeometry args={[11.3, 0.04, 0.12]} />
        <meshStandardMaterial color="#2a2224" metalness={0.8} roughness={0.4} />
      </mesh>
      {balls.map((x) => (
        <mesh key={x} position={[x, -0.1, 0.0]}><sphereGeometry args={[0.045, 20, 20]} /><meshStandardMaterial color="#ffffff" metalness={1} roughness={0.05} /></mesh>
      ))}
      {[-5.8, 5.8].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <RoundedBox args={[0.24, 0.5, 0.42]} radius={0.06} smoothness={4} position={[0, 0.12, -0.06]}>
            <meshStandardMaterial color="#cfc9cb" metalness={1} roughness={0.22} />
          </RoundedBox>
          <mesh position={[0, 0.12, 0.16]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.05, 0.05, 0.02, 24]} /><meshStandardMaterial color="#ffb21a" metalness={1} roughness={0.2} /></mesh>
        </group>
      ))}
    </group>
  );
}

// The ticket pool: one printing ticket plus RAIL_COUNT clipped to the rail.
function Tickets() {
  const textures = useMemo(() => FAKE_ORDERS.map((o) => ticketTexture({ ...o, stamp: "PLACED" })), []);
  const hero1 = useMemo(() => ({
    plain: ticketTexture({ ...SIM_CALL.ticket }),
    stamped: ticketTexture({ ...SIM_CALL.ticket, stamp: "PLACED" }),
  }), []);
  const printing = useRef<THREE.Mesh>(null);
  const printMat = useRef<THREE.MeshStandardMaterial>(null);
  const rail = useRef<(THREE.Group | null)[]>([]);
  const flash = useRef<THREE.PointLight>(null);
  const cycle = useRef(0);
  const lastPh = useRef(0);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const ph = phaseNow(t);
    hero.simPhase = ph;
    if (hero.scroll <= 0.001 && ph < lastPh.current) cycle.current++;
    lastPh.current = ph;

    // printing ticket: rises out of the slot, then hops to the first rail slot
    const m = printing.current!, mat = printMat.current!;
    const grow = seg(ph, 3.6, 5.6);
    const hop = seg(ph, 5.6, 6.8);
    const h = Math.max(grow, 0.001) * TICKET_H;
    const tex = ph > 6.8 ? hero1.stamped : hero1.plain;
    if (mat.map !== tex) { mat.map = tex; mat.needsUpdate = true; }
    tex.repeat.set(1, hop > 0 ? 1 : h / TICKET_H);
    tex.offset.set(0, hop > 0 ? 0 : 1 - h / TICKET_H);
    const fromY = SLOT_Y + h / 2, toY = RAIL_Y - 0.12 - TICKET_H / 2;
    const slide = seg(ph, 7.6, 8.8) * RAIL_DX;
    m.visible = ph > 3.6;
    m.scale.set(1, hop > 0 ? 1 : h / TICKET_H, 1);
    m.position.set(
      THREE.MathUtils.lerp(PRINTER.x, RAIL_X0, hop) + slide,
      THREE.MathUtils.lerp(fromY, toY, hop) + Math.sin(hop * Math.PI) * 0.55,
      THREE.MathUtils.lerp(PRINTER.z + 0.02, 0.06, hop),
    );
    m.rotation.z = Math.sin(hop * Math.PI) * -0.18 + (hop >= 1 ? Math.sin(t * 1.6) * 0.012 : 0);

    const stamp = seg(ph, 6.8, 7.3) * (1 - seg(ph, 7.3, 8.4));
    if (flash.current) { flash.current.intensity = stamp * 5; flash.current.position.set(m.position.x, m.position.y, 1.2); }

    rail.current.forEach((g, i) => {
      if (!g) return;
      const x = RAIL_X0 + RAIL_DX * (i + 1) + slide;
      g.position.set(x, toY, 0.06 - i * 0.01);
      g.rotation.z = Math.sin(t * 1.3 + i * 1.7) * 0.02;
      const fade = i === RAIL_COUNT - 1 ? 1 - seg(ph, 7.6, 8.8) : 1;
      g.visible = x < 6.2;
      const mesh = g.children[0] as THREE.Mesh;
      const mm = mesh.material as THREE.MeshStandardMaterial;
      mm.opacity = fade;
      const want = textures[(i + cycle.current) % textures.length];
      if (mm.map !== want) { mm.map = want; mm.needsUpdate = true; }
    });
  });

  return (
    <group>
      <mesh ref={printing} castShadow>
        <planeGeometry args={[TICKET_W, TICKET_H]} />
        <meshStandardMaterial ref={printMat} roughness={0.85} metalness={0} side={THREE.DoubleSide} />
      </mesh>
      {Array.from({ length: RAIL_COUNT }, (_, i) => (
        <group key={i} ref={(el) => { rail.current[i] = el; }}>
          <mesh>
            <planeGeometry args={[TICKET_W, TICKET_H]} />
            <meshStandardMaterial roughness={0.85} transparent side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, TICKET_H / 2 + 0.02, 0.02]}>
            <boxGeometry args={[0.16, 0.08, 0.05]} />
            <meshStandardMaterial color="#d9d4d6" metalness={1} roughness={0.2} />
          </mesh>
        </group>
      ))}
      <pointLight ref={flash} color="#3ee6a8" distance={4} decay={2} intensity={0} />
    </group>
  );
}

// Camera: hero framing in the simulation, chapter framings in the story.
const SHOTS = [
  { p: [-0.2, 2.6, 12.2], l: [-0.9, 1.75, 0] }, // hero
  { p: [-3.6, 2.2, 7.4], l: [-5.2, 1.7, 0] }, // caller ID
  { p: [-2.6, 2.3, 7.6], l: [-4.4, 1.6, 0] }, // same again?
  { p: [-1.6, 2.1, 6.6], l: [-3.4, 1.6, 0] }, // quote prints
  { p: [1.2, 2.6, 8.8], l: [-0.4, 2.2, 0] }, // placed on the rail
];
function CameraRig() {
  const { camera, size } = useThree();
  const look = useRef(new THREE.Vector3(...(SHOTS[0].l as [number, number, number])));
  useFrame((state) => {
    const k = hero.scroll * 4;
    const i = Math.min(Math.floor(k), 3), f = ease(k - i);
    const a = SHOTS[i], b = SHOTS[Math.min(i + 1, 4)];
    const portrait = size.width < size.height;
    const target = new THREE.Vector3(...(a.p as [number, number, number])).lerp(new THREE.Vector3(...(b.p as [number, number, number])), f);
    const lookT = new THREE.Vector3(...(a.l as [number, number, number])).lerp(new THREE.Vector3(...(b.l as [number, number, number])), f);
    if (portrait) target.z += 6;
    target.x += state.pointer.x * 0.35; target.y += state.pointer.y * 0.18;
    camera.position.lerp(target, 0.06);
    look.current.lerp(lookT, 0.06);
    camera.lookAt(look.current);
  });
  return null;
}

function Lights() {
  return (
    <>
      <ambientLight intensity={0.12} color="#ffd6de" />
      <spotLight position={[1.5, 7.5, 3.5]} angle={0.55} penumbra={0.8} intensity={28} color="#ffcf8a" />
      <spotLight position={[-4, 6, 2]} angle={0.5} penumbra={0.9} intensity={18} color="#ffb21a" />
      <directionalLight position={[-6, 3, -4]} intensity={1.1} color="#ff6b8a" />
      <directionalLight position={[6, 2, 4]} intensity={0.35} color="#a7ffe2" />
    </>
  );
}

function Counter() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
      <planeGeometry args={[40, 16]} />
      <MeshReflectorMaterial resolution={512} mirror={0.55} blur={[260, 80]} mixBlur={1.2} mixStrength={1.2} depthScale={0.6} minDepthThreshold={0.6} color="#3a0614" metalness={0.6} roughness={0.38} />
    </mesh>
  );
}

export default function HeroScene({ onReady }: { onReady?: () => void }) {
  const [dpr, setDpr] = useState(1.5);
  return (
    <Canvas
      dpr={[1, dpr]}
      camera={{ position: [-0.2, 2.6, 12.2], fov: 36, near: 0.1, far: 80 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      onCreated={() => requestAnimationFrame(() => onReady?.())}
      aria-label="A simulated phone call: voice particles flow into a receipt printer, the ticket prints with the VAT total and is clipped to the kitchen rail"
    >
      <PerformanceMonitor onDecline={() => setDpr(1)} />
      <fog attach="fog" args={["#2a0410", 9, 26]} />
      <Env />
      <Backdrop />
      <Lights />
      <Counter />
      <Rail />
      <Printer />
      <CallerRing />
      <Voice />
      <Tickets />
      <CameraRig />
      <EffectComposer multisampling={0}>
        <Bloom intensity={0.7} luminanceThreshold={0.92} luminanceSmoothing={0.15} mipmapBlur />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={0.25} darkness={0.55} />
      </EffectComposer>
    </Canvas>
  );
}

"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

import { useAdaptivePerf } from "@/hooks/use-adaptive-perf";

interface NeuralOrbProps {
  className?: string;
}

/**
 * WebGL orb on desktop, static CSS/SVG approximation on mobile / low-end / reduced-motion.
 *
 * The WebGL version is the heaviest single component on the home page (480 particles
 * + wireframe icosahedron, rendered every frame), so we gate it behind `disableHeavy`
 * and ship the lightweight fallback to the devices that actually need help.
 */
export function NeuralOrb({ className }: NeuralOrbProps) {
  const perf = useAdaptivePerf();
  if (!perf.ready || perf.disableHeavy) {
    return <NeuralOrbFallback className={className} />;
  }
  return <NeuralOrbWebGL className={className} />;
}

function NeuralOrbFallback({ className }: NeuralOrbProps) {
  return (
    <div
      aria-hidden
      className={"relative h-full w-full overflow-hidden " + (className ?? "")}
    >
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="relative h-[70%] w-[70%] max-h-[420px] max-w-[420px]">
          {/* Static glow halo */}
          <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_50%_50%,rgba(99,102,241,0.35),transparent_70%)]" />
          {/* Two static ring outlines instead of an animated wireframe sphere */}
          <div className="absolute inset-[12%] rounded-full border border-white/15" />
          <div
            className="absolute inset-[24%] rounded-full border border-white/10"
            style={{ transform: "rotate(35deg)" }}
          />
          <div
            className="absolute inset-[36%] rounded-full border border-white/8"
            style={{ transform: "rotate(-25deg)" }}
          />
          {/* Center dot */}
          <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 shadow-[0_0_24px_rgba(196,181,253,0.8)]" />
        </div>
      </div>
    </div>
  );
}

function NeuralOrbWebGL({ className }: NeuralOrbProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = ref.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      55,
      mount.clientWidth / mount.clientHeight,
      0.1,
      100
    );
    camera.position.z = 3.4;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    // Cap at 1.5 even on desktop retina — visually indistinguishable, 30%+ less GPU work.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    // Wireframe icosahedron — drop detail level from 4 (1280 tris) to 3 (320 tris).
    const geo = new THREE.IcosahedronGeometry(1.1, 3);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x818cf8,
      wireframe: true,
      transparent: true,
      opacity: 0.7,
    });
    const mesh = new THREE.Mesh(geo, mat);
    scene.add(mesh);

    // Inner glow sphere — drop from 64×64 segments to 32×32; visually identical.
    const innerGeo = new THREE.SphereGeometry(0.85, 32, 32);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x6366f1,
      transparent: true,
      opacity: 0.16,
    });
    const inner = new THREE.Mesh(innerGeo, innerMat);
    scene.add(inner);

    // Particles around. 320 instead of 480 — perceptually identical.
    const pCount = 320;
    const positions = new Float32Array(pCount * 3);
    const colorArr = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const r = 1.6 + Math.random() * 0.7;
      const phi = Math.acos(2 * Math.random() - 1);
      const theta = Math.random() * Math.PI * 2;
      positions[i * 3 + 0] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
      const t = Math.random();
      colorArr[i * 3 + 0] = 0.55 + t * 0.4;
      colorArr[i * 3 + 1] = 0.5 + (1 - t) * 0.4;
      colorArr[i * 3 + 2] = 0.95;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute("color", new THREE.BufferAttribute(colorArr, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.026,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(pGeo, pMat);
    scene.add(points);

    let raf = 0;
    let running = false;
    let onScreen = true;

    const onMove = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      mesh.rotation.y += (nx * 0.6 - mesh.rotation.y) * 0.06;
      mesh.rotation.x += (-ny * 0.4 - mesh.rotation.x) * 0.06;
    };

    const tick = (t: number) => {
      const time = t * 0.0006;
      mesh.rotation.y += 0.0025;
      mesh.rotation.x += 0.001;
      points.rotation.y -= 0.001;
      const s = 1 + Math.sin(time * 1.8) * 0.04;
      inner.scale.setScalar(s);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };

    const start = () => {
      if (running) return;
      running = true;
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      if (!running) return;
      running = false;
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const onResize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };

    const onVisibility = () => {
      if (document.hidden) stop();
      else if (onScreen) start();
    };

    // Pause the render loop when the canvas is offscreen — this single canvas
    // costs ~6ms/frame on integrated graphics, so not running it while the user
    // scrolls past is a meaningful win.
    const io = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        if (entry.isIntersecting && !document.hidden) start();
        else stop();
      },
      { rootMargin: "100px" }
    );
    io.observe(mount);

    const ro = new ResizeObserver(onResize);
    ro.observe(mount);
    mount.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    start();

    return () => {
      stop();
      io.disconnect();
      ro.disconnect();
      mount.removeEventListener("mousemove", onMove);
      document.removeEventListener("visibilitychange", onVisibility);
      geo.dispose();
      mat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={ref} aria-hidden className={"relative h-full w-full " + (className ?? "")} />;
}

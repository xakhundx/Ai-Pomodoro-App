import React, {
  Suspense,
  useRef,
  useState,
  useEffect,
  useMemo,
  Component,
  ErrorInfo,
  ReactNode,
} from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Sphere, MeshDistortMaterial } from '@react-three/drei';
import * as THREE from 'three';
import gokuImage from '../assets/goku_vegeta.webp';
import { AppTheme, PRESET_THEMES } from '../themes/themeEngine';

// Bounded LRU cache of prepared 3D sphere textures so toggling personas (e.g. Isagi <-> Rin <-> Ego)
// swaps instantaneously (0ms) with zero WebGL flicker or GPU shader recompilation.
const MAX_CACHED_TEXTURES = 24;
const orbTextureCache = new Map<string, THREE.Texture>();

function getCachedOrbTexture(url: string): THREE.Texture | null {
  const existing = orbTextureCache.get(url);
  if (!existing) return null;
  // Refresh LRU recency
  orbTextureCache.delete(url);
  orbTextureCache.set(url, existing);
  return existing;
}

function storeCachedOrbTexture(url: string, tex: THREE.Texture, activeTex: THREE.Texture | null) {
  orbTextureCache.delete(url);
  orbTextureCache.set(url, tex);
  while (orbTextureCache.size > MAX_CACHED_TEXTURES) {
    const oldestEntry = orbTextureCache.entries().next().value as
      | [string, THREE.Texture]
      | undefined;
    if (!oldestEntry) break;
    const [oldUrl, oldTex] = oldestEntry;
    if (oldTex === activeTex) break;
    orbTextureCache.delete(oldUrl);
    oldTex.dispose();
  }
}

// Mobile-Safe Error Boundary so WebGL context failure never crashes the React UI
interface ErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}
interface ErrorBoundaryState {
  hasError: boolean;
}
class WebGLErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.warn(
      'WebGL / Canvas encountered an error, rendering mobile fallback orb:',
      error,
      errorInfo
    );
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function TouchParticles({ trigger, color }: { trigger: number; color: string }) {
  const pointsRef = useRef<THREE.Points>(null);
  const activeRef = useRef(false);
  const [particles, setParticles] = useState<Float32Array | null>(null);

  useEffect(() => {
    if (trigger > 0) {
      const count = typeof window !== 'undefined' && window.innerWidth < 768 ? 90 : 160;
      const newParticles = new Float32Array(count * 3);
      for (let i = 0; i < count * 3; i++) {
        newParticles[i] = (Math.random() - 0.5) * 0.6;
      }
      activeRef.current = true;
      setParticles(newParticles);
      if (pointsRef.current) {
        const mat = pointsRef.current.material as THREE.PointsMaterial;
        mat.opacity = 1;
        pointsRef.current.visible = true;
        pointsRef.current.geometry.setAttribute(
          'position',
          new THREE.BufferAttribute(newParticles, 3)
        );
        pointsRef.current.geometry.attributes.position.needsUpdate = true;
      }
    }
  }, [trigger]);

  useFrame(() => {
    if (!pointsRef.current || !particles || !activeRef.current) return;
    const mat = pointsRef.current.material as THREE.PointsMaterial;
    // Halt expansion once faded out so vertex positions never overflow to Infinity/NaN in WebGL
    if (mat.opacity <= 0.01) {
      mat.opacity = 0;
      pointsRef.current.visible = false;
      activeRef.current = false;
      return;
    }
    const positions = pointsRef.current.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < positions.length; i++) {
      positions[i] *= 1.08;
    }
    mat.opacity *= 0.93;
    pointsRef.current.geometry.attributes.position.needsUpdate = true;
  });

  if (!particles || trigger === 0) return null;

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[particles, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.075}
        color={color}
        transparent
        opacity={1}
        sizeAttenuation
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

function createProceduralThemeTexture(theme: AppTheme): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, theme.primary);
  grad.addColorStop(0.5, theme.secondary);
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.4;
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    const y = (i / 14) * 512;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      170,
      y + (i % 2 === 0 ? 40 : -40),
      340,
      y + (i % 2 === 0 ? -40 : 40),
      512,
      y
    );
    ctx.stroke();
  }

  const radial = ctx.createRadialGradient(256, 256, 20, 256, 256, 220);
  radial.addColorStop(0, '#ffffff');
  radial.addColorStop(0.35, theme.accent);
  radial.addColorStop(1, 'transparent');
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, 512, 512);

  ctx.globalAlpha = 0.9;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(theme.interestPrompt.toUpperCase().slice(0, 14), 256, 268);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  // Positive repeat(2, 1) with offset(0, 0) maps front hemisphere (u: 0..0.5) cleanly left-to-right (no mirroring!)
  tex.repeat.set(2, 1);
  tex.offset.set(0, 0);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Ensures any non-square orb artwork (e.g. 16:9 widescreen crops) is smoothly center-framed
 * into a 1:1 square texture so wrapping on the 3D sphere (`repeat(-2, 1)`) never squishes faces!
 */
function configureOrbTexture(tex: THREE.Texture): THREE.Texture {
  const img = tex.image as HTMLImageElement | undefined;
  let finalTex: THREE.Texture = tex;

  if (img && img.width > 0 && img.height > 0 && Math.abs(img.width - img.height) > 8) {
    const side = Math.min(1024, Math.max(512, Math.min(img.width, img.height)));
    const cropSize = Math.min(img.width, img.height);
    const sx = Math.max(0, Math.floor((img.width - cropSize) / 2));
    // Slightly top-weighted vertical crop so character heads/eyes remain centered
    const sy = Math.max(0, Math.floor((img.height - cropSize) * 0.22));
    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, side, side);
      const squaredTex = new THREE.CanvasTexture(canvas);
      tex.dispose();
      finalTex = squaredTex;
    }
  }

  finalTex.colorSpace = THREE.SRGBColorSpace;
  finalTex.wrapS = THREE.RepeatWrapping;
  finalTex.wrapT = THREE.ClampToEdgeWrapping;
  // Positive repeat(2, 1) with offset(0, 0) centers the front hemisphere at u=0.25 -> texU=0.5 without horizontal mirroring!
  finalTex.repeat.set(2, 1);
  finalTex.offset.set(0, 0);
  finalTex.minFilter = THREE.LinearMipmapLinearFilter;
  finalTex.magFilter = THREE.LinearFilter;
  finalTex.generateMipmaps = true;
  finalTex.anisotropy = 8; // Sharp mipmap filtering at curved sphere limbs (auto-clamped by Three.js to GPU max)
  finalTex.needsUpdate = true;
  return finalTex;
}

function LoadingOrb({ color }: { color: string }) {
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (ringRef.current) ringRef.current.rotation.z += delta * 2;
  });
  return (
    <mesh ref={ringRef}>
      <ringGeometry args={[0.85, 0.9, 32]} />
      <meshBasicMaterial color={color} transparent opacity={0.6} side={THREE.DoubleSide} />
    </mesh>
  );
}

function AICore({
  mode,
  isRunning,
  theme,
  personaKey,
  burstTrigger,
}: {
  mode: string;
  isRunning: boolean;
  theme: AppTheme;
  personaKey: string;
  burstTrigger: number;
}) {
  const coreRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<any>(null);
  const baseScaleRef = useRef(1);
  const [hovered, setHover] = useState(false);
  const [clickTrigger, setClickTrigger] = useState(0);
  const prevPersonaKeyRef = useRef(personaKey);

  // Create fallback texture once per world primary/secondary palette; never flash it over an already loaded portrait!
  const fallbackTexture = useMemo(
    () => createProceduralThemeTexture(theme),
    [theme.id, theme.primary, theme.secondary, theme.accent, theme.interestPrompt]
  );

  const initialUrl = theme.orbImageUrl || gokuImage;
  const [loadedTexture, setLoadedTexture] = useState<THREE.Texture>(
    () => getCachedOrbTexture(initialUrl) || fallbackTexture
  );
  const activeTextureRef = useRef<THREE.Texture>(loadedTexture);
  activeTextureRef.current = loadedTexture;

  useEffect(() => {
    return () => {
      // Only dispose fallback texture if it is not currently bound to the live mesh
      if (activeTextureRef.current !== fallbackTexture) {
        fallbackTexture.dispose();
      }
    };
  }, [fallbackTexture]);

  // Trigger a responsive 3D energy pulse & particle burst whenever the user switches AI personas!
  useEffect(() => {
    if (prevPersonaKeyRef.current !== personaKey) {
      prevPersonaKeyRef.current = personaKey;
      baseScaleRef.current = 0.86;
      setClickTrigger(prev => prev + 1);
    }
  }, [personaKey]);

  useEffect(() => {
    let cancelled = false;
    const targetUrl = theme.orbImageUrl || gokuImage;

    // Instant 0ms swap from LRU cache when toggling personas or revisiting a world
    const cached = getCachedOrbTexture(targetUrl);
    if (cached) {
      setLoadedTexture(cached);
      return;
    }

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      targetUrl,
      rawTex => {
        if (cancelled) {
          rawTex.dispose();
          return;
        }
        const prepared = configureOrbTexture(rawTex);
        storeCachedOrbTexture(targetUrl, prepared, activeTextureRef.current);
        setLoadedTexture(prepared);
      },
      undefined,
      () => {
        if (!cancelled) {
          setLoadedTexture(fallbackTexture);
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, [theme.orbImageUrl, fallbackTexture]);

  // Keep a single WebGL shader material mounted and update its texture binding in-place (zero stutter!)
  useEffect(() => {
    if (materialRef.current) {
      materialRef.current.map = loadedTexture;
      materialRef.current.needsUpdate = true;
    }
  }, [loadedTexture]);

  useEffect(() => {
    if (burstTrigger > 0) {
      setClickTrigger(prev => prev + 1);
    }
  }, [burstTrigger]);

  useFrame(state => {
    if (coreRef.current) {
      baseScaleRef.current = THREE.MathUtils.lerp(baseScaleRef.current, hovered ? 0.86 : 1, 0.1);

      if (isRunning && mode === 'Work') {
        const scale = baseScaleRef.current + Math.sin(state.clock.elapsedTime * 2) * 0.05;
        coreRef.current.scale.set(scale, scale, scale);
      } else if (isRunning && mode === 'Break') {
        const scale = baseScaleRef.current + Math.sin(state.clock.elapsedTime * 0.5) * 0.02;
        coreRef.current.scale.set(scale, scale, scale);
      } else {
        coreRef.current.scale.set(
          baseScaleRef.current,
          baseScaleRef.current,
          baseScaleRef.current
        );
      }

      const spinSpeed = isRunning && mode === 'Work' ? 0.8 : 0.35;
      // Keep gentle 3D sway (~±43°) centered on the front portrait so the wrap seam never faces the user
      coreRef.current.rotation.y = Math.sin(state.clock.elapsedTime * spinSpeed) * (Math.PI / 4.2);
      coreRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.3) * 0.05;
      coreRef.current.position.y = Math.sin(state.clock.elapsedTime) * 0.1;
    }
  });

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const sphereSegments = isMobile ? 48 : 80;

  return (
    <group>
      <Sphere
        ref={coreRef}
        args={[1, sphereSegments, sphereSegments]}
        onPointerOver={() => setHover(true)}
        onPointerOut={() => setHover(false)}
        onPointerDown={() => setClickTrigger(prev => prev + 1)}
      >
        <MeshDistortMaterial
          ref={materialRef}
          map={loadedTexture}
          color={hovered ? '#ffffff' : '#fcfdff'}
          attach="material"
          distort={isRunning && mode === 'Work' ? 0.11 : 0.05}
          speed={isRunning && mode === 'Work' ? 3.2 : isRunning && mode === 'Break' ? 0.9 : 1.6}
          roughness={0.36}
          metalness={0.12}
          emissive={theme.coreEmissive || '#18181b'}
          emissiveIntensity={hovered ? 0.22 : 0.08}
        />
      </Sphere>
      <TouchParticles trigger={clickTrigger} color={theme.particleColor} />
    </group>
  );
}

function AvatarCanvas({
  mode = 'Work',
  isRunning = false,
  theme = PRESET_THEMES.dragonball,
  personaKey = 'dragonball:Mentor',
  burstTrigger = 0,
}: {
  mode?: string;
  isRunning?: boolean;
  theme?: AppTheme;
  personaKey?: string;
  burstTrigger?: number;
}) {
  // Mobile fallback if WebGL is unavailable or crashes on mobile device
  const fallbackUI = (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          width: '176px',
          height: '176px',
          borderRadius: '50%',
          backgroundImage: theme.orbImageUrl ? `url(${theme.orbImageUrl})` : undefined,
          backgroundColor: theme.primary,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          boxShadow: `0 0 35px ${theme.primary}, 0 0 70px ${theme.accent}66, inset 0 0 20px rgba(255,255,255,0.4)`,
          animation: 'pulseGlow 3s ease-in-out infinite',
          transition: 'background-image 0.35s ease, box-shadow 0.35s ease',
        }}
      />
    </div>
  );

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        touchAction: 'pan-y',
      }}
    >
      <WebGLErrorBoundary fallback={fallbackUI}>
        <Canvas
          dpr={typeof window !== 'undefined' && window.innerWidth < 768 ? [1, 1.5] : [1, 2]}
          camera={{ position: [0, 0, 3.5], fov: 45 }}
          gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        >
          {/* Zero-download, offline-ready studio lighting calibrated for vivid 4K character orbs */}
          <ambientLight intensity={1.65} />
          <hemisphereLight intensity={1.25} groundColor="#0f172a" />
          <directionalLight position={[2.5, 2.5, 3.2]} intensity={1.55} />
          <directionalLight position={[-3, -2, -2]} intensity={0.85} color={theme.secondary} />
          <pointLight position={[0, 1.2, 3.0]} intensity={1.4} color={theme.accent} />
          <pointLight position={[-2, -2, 2]} intensity={0.95} color={theme.primary} />

          <Suspense fallback={<LoadingOrb color={theme.accent} />}>
            <AICore
              mode={mode}
              isRunning={isRunning}
              theme={theme}
              personaKey={personaKey}
              burstTrigger={burstTrigger}
            />
          </Suspense>
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}

export default React.memo(AvatarCanvas);

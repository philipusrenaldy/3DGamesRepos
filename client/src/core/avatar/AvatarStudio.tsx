import React, { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import {
  ArrowLeft,
  Check,
  Dices,
  DoorOpen,
  Glasses,
  RotateCw,
  Shirt,
  Smile,
  Sparkles,
  User,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  AVATAR_HAIR_COLORS,
  AVATAR_OUTFIT_COLORS,
  AVATAR_PANTS_COLORS,
  AVATAR_SHOE_COLORS,
  AVATAR_SKIN_COLORS,
  AvatarConfig,
  BOTTOM_STYLES,
  EYEWEAR_ACCESSORIES,
  FACE_EXPRESSIONS,
  generateRandomAvatarConfig,
  HAIR_STYLES,
  HEADWEAR_ACCESSORIES,
  OUTFIT_STYLES,
} from '@3dgames/shared';
import { useDeviceMode } from '../useDeviceMode';
import { ToonAvatar3D } from './ToonAvatar3D';

export interface AvatarStudioProps {
  initialNickname: string;
  initialConfig: AvatarConfig;
  mode: 'entry' | 'edit';
  isConnected?: boolean;
  onlineCount?: number;
  seatedSummary?: string;
  submitting?: boolean;
  onConfirm: (nickname: string, config: AvatarConfig) => void | Promise<void>;
  onCancel?: () => void;
}

type StudioTab = 'face_hair' | 'outfit' | 'accessories';

export const AvatarStudio: React.FC<AvatarStudioProps> = ({
  initialNickname,
  initialConfig,
  mode,
  isConnected = true,
  onlineCount,
  seatedSummary,
  submitting = false,
  onConfirm,
  onCancel,
}) => {
  const { isTouchDevice, isShortLandscape } = useDeviceMode();
  const [nickname, setNickname] = useState(initialNickname);
  const [config, setConfig] = useState<AvatarConfig>(initialConfig);
  const [previewPose, setPreviewPose] = useState<'idle' | 'walk' | 'seated'>('idle');
  const [activeTab, setActiveTab] = useState<StudioTab>('outfit');

  const handleRandomize = () => {
    setConfig(generateRandomAvatarConfig());
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (mode === 'entry' && !isConnected) return;
    const cleanNick =
      nickname.trim() || `Pemain-${Math.floor(100 + Math.random() * 899)}`;
    void onConfirm(cleanNick, config);
  };

  const isModal = mode === 'edit';

  return (
    <div
      className={
        isModal
          ? `fixed inset-0 z-50 flex items-center justify-center bg-[#1A1510]/60 backdrop-blur-sm ${
              isShortLandscape ? 'p-1.5 overflow-hidden' : 'p-3 sm:p-6 overflow-y-auto'
            }`
          : `relative w-full h-full ${
              isShortLandscape ? 'overflow-hidden' : 'overflow-y-auto'
            } bg-gradient-to-br from-[#FAF5EB] via-[#F3EADB] to-[#EADDC7] text-[#241D15]`
      }
      style={
        isShortLandscape
          ? {
              paddingTop: 'max(0.35rem, env(safe-area-inset-top))',
              paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
              paddingBottom: 'max(0.35rem, env(safe-area-inset-bottom))',
              paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
            }
          : undefined
      }
    >
      <div
        className={
          isModal
            ? `w-full max-w-6xl rounded-3xl border-2 border-[#D4AF37]/55 bg-[#FFFDF9] text-[#241D15] shadow-2xl overflow-hidden ${
                isShortLandscape ? 'h-full flex flex-col' : 'my-auto'
              }`
            : isShortLandscape
            ? 'mx-auto max-w-7xl h-full flex flex-col overflow-hidden'
            : 'mx-auto max-w-7xl min-h-full px-4 sm:px-8 py-5 sm:py-8 flex flex-col justify-center'
        }
      >
        {/* Header */}
        <header
          className={`shrink-0 flex flex-wrap items-center justify-between gap-2 ${
            isModal
              ? isShortLandscape
                ? 'px-3.5 py-1.5 border-b border-[#E5D7BE] bg-gradient-to-r from-[#FFFDF9] to-[#F5ECDC]'
                : 'px-6 py-4 border-b border-[#E5D7BE] bg-gradient-to-r from-[#FFFDF9] to-[#F5ECDC]'
              : isShortLandscape
              ? 'mb-1.5 px-1'
              : 'mb-6'
          }`}
        >
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <div
              className={`flex shrink-0 items-center justify-center rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#D4AF37] to-[#AE7F1E] text-white shadow-md ${
                isShortLandscape ? 'h-8 w-8' : 'h-12 w-12'
              }`}
            >
              <Sparkles className={isShortLandscape ? 'w-4 h-4' : 'w-6 h-6'} />
            </div>
            <div className="min-w-0">
              <h1
                className={`font-display font-extrabold tracking-tight text-[#1E1710] truncate ${
                  isShortLandscape ? 'text-base' : 'text-xl sm:text-2xl'
                }`}
              >
                {isModal ? 'Edit Avatar 3D' : 'Grand Resort Hub · Avatar Studio'}
              </h1>
              {!isShortLandscape && (
                <p className="text-sm text-[#5C4B38] leading-snug mt-0.5">
                  Rancang karakter Kenney Low-Poly Mini 3D, pilih pakaian, rambut, dan 2 slot aksesoris bebas clipping
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
            {!isModal && (
              <>
                <div
                  className={`inline-flex items-center gap-1.5 rounded-full border font-bold ${
                    isShortLandscape ? 'px-2.5 py-0.5 text-[11px]' : 'px-3.5 py-1.5 text-[13px]'
                  } ${
                    isConnected
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  {isConnected ? (
                    <Wifi className={isShortLandscape ? 'w-3 h-3' : 'w-4 h-4'} />
                  ) : (
                    <WifiOff className={isShortLandscape ? 'w-3 h-3' : 'w-4 h-4'} />
                  )}
                  {isConnected ? 'Terhubung' : 'Menghubungkan...'}
                </div>
                {onlineCount !== undefined && (
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-full font-bold bg-white/90 border border-[#D4C3A8] text-[#3B2E20] ${
                      isShortLandscape ? 'px-2.5 py-0.5 text-[11px]' : 'px-3.5 py-1.5 text-[13px]'
                    }`}
                  >
                    <Users
                      className={
                        isShortLandscape ? 'w-3 h-3 text-[#B8860B]' : 'w-4 h-4 text-[#B8860B]'
                      }
                    />
                    <span>
                      {onlineCount} Online
                      {!isShortLandscape && seatedSummary ? ` · ${seatedSummary}` : ''}
                    </span>
                  </div>
                )}
              </>
            )}

            {isModal && onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className={`inline-flex items-center gap-1.5 rounded-xl border border-[#D4C3A8] bg-white hover:bg-[#F3E9D6] font-bold text-[#3B2E20] transition ${
                  isShortLandscape ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm'
                }`}
                aria-label="Kembali ke Lounge"
              >
                <X className="w-4 h-4" />
                Tutup
              </button>
            )}
          </div>
        </header>

        {/* Main Studio Grid — 2 kolom ringkas (40% preview / 60% opsi scrollable) pada layar pendek landscape */}
        <div
          className={
            isShortLandscape
              ? `flex-1 min-h-0 flex flex-row gap-2.5 overflow-hidden ${isModal ? 'p-2.5' : ''}`
              : `grid grid-cols-1 lg:grid-cols-12 gap-6 ${
                  isModal ? 'p-5 sm:p-6 max-h-[82vh] overflow-y-auto' : ''
                }`
          }
        >
          {/* Left: 3D Interactive Bright Studio Preview (~40% pada HP landscape) */}
          <div
            className={
              isShortLandscape ? 'w-[40%] shrink-0 h-full flex flex-col' : 'lg:col-span-5 flex flex-col'
            }
          >
            <div
              className={`relative flex-1 rounded-2xl sm:rounded-3xl border-2 border-[#D4AF37]/50 bg-[#F4ECE0] shadow-xl overflow-hidden touch-canvas-surface ${
                isShortLandscape ? 'h-full min-h-0' : 'min-h-[380px] sm:min-h-[470px]'
              }`}
              onContextMenu={(e) => e.preventDefault()}
            >
              <Canvas
                shadows
                dpr={isTouchDevice ? [1, 1.5] : [1, 2]}
                camera={{ position: [0, 1.38, 3.3], fov: isShortLandscape ? 42 : 38, near: 0.1, far: 40 }}
              >
                <color attach="background" args={['#F5EFE4']} />
                <ambientLight intensity={0.86} color="#FFFDF9" />
                <hemisphereLight args={['#FFFBF2', '#DFD1BC', 0.95]} />
                <directionalLight
                  position={[3.5, 5.5, 4.5]}
                  intensity={1.18}
                  color="#FFF6E5"
                  castShadow
                  shadow-mapSize={isTouchDevice ? [512, 512] : [1024, 1024]}
                />
                <directionalLight position={[-3.5, 3.0, -3.0]} intensity={0.48} color="#E9F2FF" />

                {/* Studio Pedestal */}
                <group position={[0, -0.78, 0]}>
                  <mesh position={[0, -0.09, 0]} receiveShadow>
                    <cylinderGeometry args={[0.92, 1.04, 0.18, 48]} />
                    <meshStandardMaterial color="#EFE6D8" roughness={0.6} />
                  </mesh>
                  <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[0.82, 0.9, 48]} />
                    <meshStandardMaterial
                      color="#D4AF37"
                      metalness={0.65}
                      roughness={0.3}
                      polygonOffset
                      polygonOffsetFactor={-1}
                    />
                  </mesh>

                  {/* Kursi studio saat preview mode duduk */}
                  {previewPose === 'seated' && (
                    <group position={[0, 0, -0.05]}>
                      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
                        <boxGeometry args={[0.6, 0.07, 0.54]} />
                        <meshStandardMaterial color="#B5835A" roughness={0.55} />
                      </mesh>
                      <mesh position={[0, 0.78, -0.24]} castShadow>
                        <boxGeometry args={[0.6, 0.65, 0.07]} />
                        <meshStandardMaterial color="#9E6E47" roughness={0.58} />
                      </mesh>
                      {[
                        [-0.24, -0.21],
                        [0.24, -0.21],
                        [-0.24, 0.21],
                        [0.24, 0.21],
                      ].map(([lx, lz], idx) => (
                        <mesh key={idx} position={[lx, 0.21, lz]} castShadow>
                          <boxGeometry args={[0.055, 0.42, 0.055]} />
                          <meshStandardMaterial color="#7D5232" roughness={0.6} />
                        </mesh>
                      ))}
                    </group>
                  )}

                  {/* Karakter Toon 3D */}
                  <group position={[0, previewPose === 'seated' ? 0.46 : 0, 0]}>
                    <ToonAvatar3D
                      config={config}
                      pose={previewPose === 'seated' ? 'seated' : 'standing'}
                      isMoving={previewPose === 'walk'}
                      scale={1.08}
                    />
                  </group>

                  <ContactShadows
                    position={[0, 0.015, 0]}
                    opacity={0.32}
                    scale={3.6}
                    blur={isTouchDevice ? 1.6 : 2.1}
                    far={2.5}
                    resolution={isTouchDevice ? 256 : 512}
                  />
                </group>

                <OrbitControls
                  enablePan={false}
                  enableDamping
                  dampingFactor={0.08}
                  minDistance={1.85}
                  maxDistance={5.0}
                  minPolarAngle={0.42}
                  maxPolarAngle={Math.PI / 2.05}
                  target={[0, 0.12, 0]}
                />
              </Canvas>

              {/* Overlay Badge 360° */}
              <div
                className={`pointer-events-none absolute inline-flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur border border-[#D4AF37]/50 font-bold text-[#3D2F20] shadow-sm ${
                  isShortLandscape
                    ? 'top-2 left-2 px-2.5 py-0.5 text-[10px]'
                    : 'top-3.5 left-3.5 px-3.5 py-1.5 text-[13px]'
                }`}
              >
                <RotateCw className={isShortLandscape ? 'w-3 h-3 text-[#B8860B]' : 'w-4 h-4 text-[#B8860B]'} />
                {isTouchDevice ? 'Geser 360° · Pinch' : 'Geser Putar 360° · Scroll Zoom'}
              </div>

              {/* Preview Pose Switcher */}
              <div
                className={`absolute left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-2xl bg-white/95 backdrop-blur border border-[#D4C3A8] shadow-lg ${
                  isShortLandscape ? 'bottom-2 p-1' : 'bottom-3.5 p-1.5 gap-1.5'
                }`}
              >
                {(
                  [
                    { id: 'idle', label: 'Berdiri' },
                    { id: 'walk', label: 'Jalan' },
                    { id: 'seated', label: 'Duduk' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreviewPose(p.id)}
                    className={`rounded-xl font-bold transition ${
                      isShortLandscape ? 'px-2.5 py-1 text-[11px]' : 'px-4 py-1.5 text-[13px]'
                    } ${
                      previewPose === p.id
                        ? 'bg-[#241D15] text-[#FFFDF8] shadow'
                        : 'text-[#5C4B38] hover:bg-[#EFE6D6]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Customization Form (~60% scrollable + sticky footer di HP landscape) */}
          <form
            onSubmit={handleSubmit}
            className={
              isShortLandscape
                ? 'w-[60%] min-w-0 h-full rounded-2xl border border-[#DFD2BC] bg-white/95 backdrop-blur-md shadow-xl flex flex-col overflow-hidden'
                : 'lg:col-span-7 rounded-3xl border border-[#DFD2BC] bg-white/95 backdrop-blur-md p-5 sm:p-6 shadow-xl flex flex-col justify-between gap-5'
            }
          >
            <div
              className={
                isShortLandscape
                  ? 'flex-1 min-h-0 overflow-y-auto p-3 space-y-3'
                  : 'space-y-5'
              }
            >
              {/* Nickname + Randomize */}
              <div
                className={`flex gap-2 sm:gap-3 ${
                  isShortLandscape ? 'flex-row items-end' : 'flex-col sm:flex-row items-stretch sm:items-end'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <label
                    className={`flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-[#5C4B38] ${
                      isShortLandscape ? 'text-[11px] mb-1' : 'text-[13px] mb-1.5'
                    }`}
                  >
                    <User className={isShortLandscape ? 'w-3.5 h-3.5 text-[#B8860B]' : 'w-4 h-4 text-[#B8860B]'} />
                    Nickname Pemain
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={20}
                    placeholder="Contoh: Budi, Sinta, RoyalAce"
                    className={`w-full rounded-xl bg-[#FAF6EE] border border-[#D4C3A8] font-semibold text-[#1E1710] placeholder:text-[#9C8B76] focus:outline-none focus:ring-2 focus:ring-[#D4AF37] ${
                      isShortLandscape ? 'px-3 py-1.5 text-sm' : 'px-4 py-2.5 text-[15px]'
                    }`}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleRandomize}
                  className={`shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F5EBDA] hover:bg-[#ECDEC6] border border-[#D4AF37]/70 font-extrabold text-[#4E3811] transition shadow-sm ${
                    isShortLandscape ? 'px-3 py-1.5 text-xs min-h-[36px]' : 'px-4 py-2.5 text-sm'
                  }`}
                >
                  <Dices className="w-4 h-4 text-[#B8860B]" />
                  Acak
                </button>
              </div>

              {/* Category Tabs */}
              <div
                className={`grid grid-cols-3 rounded-2xl bg-[#F4ECE0] border border-[#E2D4BC] ${
                  isShortLandscape ? 'gap-1 p-1' : 'gap-2 p-1.5'
                }`}
              >
                {(
                  [
                    { id: 'face_hair', label: isShortLandscape ? 'Wajah' : 'Wajah & Rambut', icon: Smile },
                    { id: 'outfit', label: isShortLandscape ? 'Pakaian' : 'Pakaian & Sepatu', icon: Shirt },
                    { id: 'accessories', label: isShortLandscape ? 'Aksesoris' : 'Aksesoris (2 Slot)', icon: Glasses },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-bold transition ${
                        isShortLandscape ? 'px-2 py-1.5 text-xs' : 'px-3 py-2.5 text-[13px] sm:text-sm'
                      } ${
                        active
                          ? 'bg-[#241D15] text-[#FFFDF8] shadow-md'
                          : 'text-[#5A4835] hover:bg-white/70'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tab 1: Wajah & Rambut */}
              {activeTab === 'face_hair' && (
                <div className="space-y-4">
                  {/* Warna Kulit */}
                  <div>
                    <div className="text-[13px] font-extrabold uppercase tracking-wider text-[#5C4B38] mb-2">
                      Warna Kulit
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {AVATAR_SKIN_COLORS.map((hex) => {
                        const active = config.skinColor.toLowerCase() === hex.toLowerCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setConfig((c) => ({ ...c, skinColor: hex }))}
                            className={`h-9 w-9 rounded-full border-2 transition transform ${
                              active
                                ? 'border-[#B8860B] scale-110 ring-2 ring-[#D4AF37]/60'
                                : 'border-[#D8CBB8] hover:scale-105'
                            }`}
                            style={{ backgroundColor: hex }}
                            aria-label={`Warna kulit ${hex}`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Gaya Rambut (7 Gaya) */}
                  <div>
                    <div className="text-[13px] font-extrabold uppercase tracking-wider text-[#5C4B38] mb-2">
                      Gaya Rambut ({HAIR_STYLES.length} Pilihan)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {HAIR_STYLES.map((style) => (
                        <button
                          key={style.id}
                          type="button"
                          onClick={() => setConfig((c) => ({ ...c, hairStyle: style.id }))}
                          className={`rounded-xl px-3.5 py-2 text-[13px] sm:text-sm font-bold border transition ${
                            config.hairStyle === style.id
                              ? 'bg-[#241D15] text-[#FFFDF8] border-[#241D15] shadow-sm'
                              : 'bg-[#FAF6EE] text-[#4A3B2B] border-[#DFD2BC] hover:bg-[#F2E9D8]'
                          }`}
                        >
                          {style.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Warna Rambut */}
                  <div>
                    <div className="text-[13px] font-extrabold uppercase tracking-wider text-[#5C4B38] mb-2">
                      Warna Rambut
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {AVATAR_HAIR_COLORS.map((hex) => {
                        const active = config.hairColor.toLowerCase() === hex.toLowerCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setConfig((c) => ({ ...c, hairColor: hex }))}
                            className={`h-8 w-8 rounded-full border-2 transition ${
                              active
                                ? 'border-[#B8860B] scale-110 ring-2 ring-[#D4AF37]/60'
                                : 'border-[#D8CBB8] hover:scale-105'
                            }`}
                            style={{ backgroundColor: hex }}
                            aria-label={`Warna rambut ${hex}`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Ekspresi Wajah */}
                  <div>
                    <div className="text-[13px] font-extrabold uppercase tracking-wider text-[#5C4B38] mb-2">
                      Ekspresi Wajah
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {FACE_EXPRESSIONS.map((expr) => (
                        <button
                          key={expr.id}
                          type="button"
                          onClick={() => setConfig((c) => ({ ...c, faceExpression: expr.id }))}
                          className={`rounded-xl px-4 py-2 text-[13px] sm:text-sm font-bold border transition ${
                            config.faceExpression === expr.id
                              ? 'bg-[#1C6E52] text-white border-[#1C6E52] shadow-sm'
                              : 'bg-[#FAF6EE] text-[#4A3B2B] border-[#DFD2BC] hover:bg-[#F2E9D8]'
                          }`}
                        >
                          {expr.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Pakaian & Sepatu */}
              {activeTab === 'outfit' && (
                <div className="space-y-4">
                  {/* Atasan (9 Gaya) */}
                  <div>
                    <div className="text-[13px] font-extrabold uppercase tracking-wider text-[#5C4B38] mb-2">
                      Gaya Atasan ({OUTFIT_STYLES.length} Pilihan)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {OUTFIT_STYLES.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setConfig((c) => ({ ...c, outfitStyle: st.id }))}
                          className={`rounded-xl px-3.5 py-2 text-[13px] sm:text-sm font-bold border transition ${
                            config.outfitStyle === st.id
                              ? 'bg-[#1F4E8C] text-white border-[#1F4E8C] shadow-sm'
                              : 'bg-[#FAF6EE] text-[#4A3B2B] border-[#DFD2BC] hover:bg-[#F2E9D8]'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Warna Atasan */}
                  <div>
                    <div className="text-[13px] font-extrabold uppercase tracking-wider text-[#5C4B38] mb-2">
                      Warna Atasan
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {AVATAR_OUTFIT_COLORS.map((hex) => {
                        const active = config.outfitColor.toLowerCase() === hex.toLowerCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setConfig((c) => ({ ...c, outfitColor: hex }))}
                            className={`h-8 w-8 rounded-full border-2 transition ${
                              active
                                ? 'border-[#B8860B] scale-110 ring-2 ring-[#D4AF37]/60'
                                : 'border-[#D8CBB8] hover:scale-105'
                            }`}
                            style={{ backgroundColor: hex }}
                            aria-label={`Warna atasan ${hex}`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Bawahan (4 Gaya) + Warna Bawahan */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#ECE1CE]">
                    <div>
                      <div className="text-[13px] font-extrabold uppercase tracking-wider text-[#5C4B38] mb-2">
                        Gaya Bawahan
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {BOTTOM_STYLES.map((bm) => (
                          <button
                            key={bm.id}
                            type="button"
                            onClick={() => setConfig((c) => ({ ...c, bottomStyle: bm.id }))}
                            className={`rounded-xl px-3.5 py-2 text-[13px] font-bold border transition ${
                              config.bottomStyle === bm.id
                                ? 'bg-[#241D15] text-[#FFFDF8] border-[#241D15] shadow-sm'
                                : 'bg-[#FAF6EE] text-[#4A3B2B] border-[#DFD2BC] hover:bg-[#F2E9D8]'
                            }`}
                          >
                            {bm.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-[13px] font-extrabold uppercase tracking-wider text-[#5C4B38] mb-2">
                        Warna Bawahan
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {AVATAR_PANTS_COLORS.map((hex) => {
                          const active = config.pantsColor.toLowerCase() === hex.toLowerCase();
                          return (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => setConfig((c) => ({ ...c, pantsColor: hex }))}
                              className={`h-8 w-8 rounded-full border-2 transition ${
                                active
                                  ? 'border-[#B8860B] scale-110 ring-2 ring-[#D4AF37]/60'
                                  : 'border-[#D8CBB8] hover:scale-105'
                              }`}
                              style={{ backgroundColor: hex }}
                              aria-label={`Warna bawahan ${hex}`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Warna Sepatu (8 Preset) */}
                  <div className="pt-2 border-t border-[#ECE1CE]">
                    <div className="text-[13px] font-extrabold uppercase tracking-wider text-[#5C4B38] mb-2">
                      Warna Sepatu ({AVATAR_SHOE_COLORS.length} Preset · Sol Kontras)
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {AVATAR_SHOE_COLORS.map((hex) => {
                        const active = config.shoeColor.toLowerCase() === hex.toLowerCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setConfig((c) => ({ ...c, shoeColor: hex }))}
                            className={`h-8 w-8 rounded-full border-2 transition ${
                              active
                                ? 'border-[#B8860B] scale-110 ring-2 ring-[#D4AF37]/60'
                                : 'border-[#D8CBB8] hover:scale-105'
                            }`}
                            style={{ backgroundColor: hex }}
                            aria-label={`Warna sepatu ${hex}`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: Aksesoris 2 Slot Independen */}
              {activeTab === 'accessories' && (
                <div className="space-y-5">
                  <div className="rounded-2xl bg-[#FAF4E8] border border-[#E2CFA8] px-4 py-3 text-[13px] text-[#5C4828] leading-relaxed">
                    <strong>2 Slot Independen:</strong> Kacamata dan Topi/Headphone dapat dipakai
                    bersamaan tanpa saling menggantikan. Posisi telah dikalibrasi anti-clipping.
                  </div>

                  {/* Slot 1: Aksesoris Wajah (Eyewear) */}
                  <div>
                    <div className="text-[13px] font-extrabold uppercase tracking-wider text-[#5C4B38] mb-2">
                      Slot 1 · Aksesoris Wajah (Eyewear)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {EYEWEAR_ACCESSORIES.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setConfig((c) => ({ ...c, eyewear: acc.id }))}
                          className={`rounded-xl px-3.5 py-2 text-[13px] sm:text-sm font-bold border transition ${
                            config.eyewear === acc.id
                              ? 'bg-[#B08322] text-white border-[#B08322] shadow-sm'
                              : 'bg-[#FAF6EE] text-[#4A3B2B] border-[#DFD2BC] hover:bg-[#F2E9D8]'
                          }`}
                        >
                          {acc.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Slot 2: Aksesoris Kepala (Headwear) */}
                  <div className="pt-2 border-t border-[#ECE1CE]">
                    <div className="text-[13px] font-extrabold uppercase tracking-wider text-[#5C4B38] mb-2">
                      Slot 2 · Aksesoris Kepala (Headwear)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {HEADWEAR_ACCESSORIES.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setConfig((c) => ({ ...c, headwear: acc.id }))}
                          className={`rounded-xl px-3.5 py-2 text-[13px] sm:text-sm font-bold border transition ${
                            config.headwear === acc.id
                              ? 'bg-[#1C6E52] text-white border-[#1C6E52] shadow-sm'
                              : 'bg-[#FAF6EE] text-[#4A3B2B] border-[#DFD2BC] hover:bg-[#F2E9D8]'
                          }`}
                        >
                          {acc.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Action Buttons — Sticky di bawah pada HP Landscape */}
            <div
              className={
                isShortLandscape
                  ? 'shrink-0 px-3 py-2 border-t border-[#ECE1CE] bg-white/95 flex items-center justify-between gap-2'
                  : 'pt-4 border-t border-[#ECE1CE] flex flex-col sm:flex-row items-center justify-between gap-3'
              }
            >
              {!isShortLandscape && (
                <p className="text-[13px] text-[#6E5C49] leading-snug">
                  Avatar tersimpan otomatis di perangkat &amp; tampil real-time bagi pemain online.
                </p>
              )}

              <div
                className={`flex flex-wrap items-center gap-2 ${
                  isShortLandscape ? 'w-full justify-end' : 'w-full sm:w-auto justify-end'
                }`}
              >
                {isModal && onCancel && (
                  <button
                    type="button"
                    onClick={onCancel}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#D4C3A8] bg-[#FAF6EE] hover:bg-[#EFE6D6] font-extrabold text-[#3D2F20] transition ${
                      isShortLandscape ? 'px-3 py-2 text-xs min-h-[40px]' : 'px-4 py-2.5 text-sm'
                    }`}
                  >
                    <ArrowLeft className="w-4 h-4" />
                    {isShortLandscape ? 'Batal' : 'Batal / Kembali ke Lounge'}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submitting || (mode === 'entry' && !isConnected)}
                  className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1C6E52] to-[#13533D] hover:from-[#218160] hover:to-[#176449] disabled:opacity-50 disabled:cursor-not-allowed font-extrabold text-white shadow-lg transition ${
                    isShortLandscape
                      ? 'px-4 py-2 text-xs min-h-[42px]'
                      : 'px-6 py-3 text-sm sm:text-[15px]'
                  }`}
                >
                  {isModal ? (
                    <>
                      <Check className="w-4 h-4" />
                      {submitting ? 'Menyimpan...' : 'Simpan & Masuk Lounge'}
                    </>
                  ) : (
                    <>
                      <DoorOpen className="w-4 h-4" />
                      {submitting ? 'Memasuki Lounge...' : 'Masuk Casino Lounge'}
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

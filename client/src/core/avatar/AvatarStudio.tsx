import React, { Suspense, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import {
  ArrowLeft,
  Check,
  Dices,
  DoorOpen,
  Palette,
  RotateCw,
  Shirt,
  Sparkles,
  User,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  AVATAR_ACCESSORY_COLORS,
  AVATAR_EYE_COLORS,
  AVATAR_HAIR_COLORS,
  AVATAR_OUTFIT_COLORS,
  AVATAR_PANTS_COLORS,
  AVATAR_SHOE_COLORS,
  AVATAR_SKIN_COLORS,
  AVATAR_TOP_INNER_COLORS,
  AvatarColors,
  AvatarConfig,
  AvatarGender,
  BLENDER_ACCESSORY_OPTIONS,
  BLENDER_BOTTOM_OPTIONS,
  BLENDER_HAIR_OPTIONS,
  BLENDER_SHOES_OPTIONS,
  BLENDER_TOP_OPTIONS,
  BlenderAccessoryId,
  BlenderBottomId,
  BlenderHairId,
  BlenderShoesId,
  BlenderTopId,
  generateRandomAvatarConfig,
  sanitizeAvatarConfig,
} from '@3dgames/shared';
import { BlenderLuxuryChair } from '../assets/BlenderModels';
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

type StudioSectionTab = 'parts' | 'colors';
type PreviewAnimMode = 'idle' | 'walk' | 'sit' | 'wave' | 'celebrate';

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
  const [config, setConfig] = useState<AvatarConfig>(() => sanitizeAvatarConfig(initialConfig));
  const [previewAnim, setPreviewAnim] = useState<PreviewAnimMode>('idle');
  const [activeTab, setActiveTab] = useState<StudioSectionTab>('parts');

  const handleGenderChange = (nextGender: AvatarGender) => {
    if (nextGender === config.gender) return;
    setConfig((prev) => ({
      ...prev,
      gender: nextGender,
      hairId:
        nextGender === 'female' && prev.hairId === 'Hair_Short'
          ? 'Hair_Bob'
          : nextGender === 'male' && prev.hairId === 'Hair_Ponytail'
          ? 'Hair_SidePart'
          : prev.hairId,
    }));
  };

  const handleColorChange = (key: keyof AvatarColors, hex: string) => {
    setConfig((prev) => {
      const nextColors: AvatarColors = { ...prev.colors, [key]: hex };
      return {
        ...prev,
        colors: nextColors,
        skinColor: nextColors.skin,
        hairColor: nextColors.hair,
        outfitColor: nextColors.top,
        pantsColor: nextColors.bottom,
        shoeColor: nextColors.shoes,
      };
    });
  };

  const handleRandomize = () => {
    setConfig(generateRandomAvatarConfig());
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (mode === 'entry' && !isConnected) return;
    const cleanNick =
      nickname.trim() || `Pemain-${Math.floor(100 + Math.random() * 899)}`;
    void onConfirm(cleanNick, sanitizeAvatarConfig(config));
  };

  const isModal = mode === 'edit';
  const swatchSize = isShortLandscape ? 'h-7 w-7' : 'h-8 w-8';

  const colorGroups: Array<{
    key: keyof AvatarColors;
    label: string;
    swatches: readonly string[];
  }> = [
    { key: 'skin', label: 'Warna Kulit', swatches: AVATAR_SKIN_COLORS },
    { key: 'hair', label: 'Warna Rambut', swatches: AVATAR_HAIR_COLORS },
    { key: 'eye', label: 'Warna Mata', swatches: AVATAR_EYE_COLORS },
    { key: 'top', label: 'Warna Atasan', swatches: AVATAR_OUTFIT_COLORS },
    { key: 'topInner', label: 'Kemeja Dalam', swatches: AVATAR_TOP_INNER_COLORS },
    { key: 'bottom', label: 'Warna Celana/Rok', swatches: AVATAR_PANTS_COLORS },
    { key: 'shoes', label: 'Warna Sepatu', swatches: AVATAR_SHOE_COLORS },
    { key: 'accessory', label: 'Warna Aksesoris', swatches: AVATAR_ACCESSORY_COLORS },
  ];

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
            ? `w-full max-w-6xl border-2 border-[#D4AF37]/55 bg-[#FFFDF9] text-[#241D15] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col ${
                isShortLandscape ? 'h-full rounded-2xl' : 'my-auto rounded-3xl'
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
              : 'mb-5'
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
                {isModal ? 'Avatar Studio 3D Pixar' : 'Grand Open-Plan Hall · Avatar Studio 3D'}
              </h1>
              {!isShortLandscape && (
                <p className="text-sm text-[#5C4B38] leading-snug mt-0.5">
                  Karakter kartun 3D Blender modular (Rambut, Baju, Celana, Sepatu, Aksesoris) + 8 Warna Real-Time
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
                aria-label="Kembali ke Grand Hall"
              >
                <X className="w-4 h-4" />
                Tutup
              </button>
            )}
          </div>
        </header>

        {/* Main Studio Grid */}
        <div
          className={
            isShortLandscape
              ? `flex-1 min-h-0 flex flex-row gap-2.5 overflow-hidden ${isModal ? 'p-2.5' : ''}`
              : `grid grid-cols-1 lg:grid-cols-12 gap-6 ${
                  isModal ? 'p-5 sm:p-6 max-h-[82vh] overflow-y-auto' : ''
                }`
          }
        >
          {/* Left: 3D Interactive 360° Preview */}
          <div
            className={
              isShortLandscape ? 'w-[39%] shrink-0 h-full flex flex-col' : 'lg:col-span-5 flex flex-col'
            }
          >
            <div
              className={`relative flex-1 rounded-2xl sm:rounded-3xl border-2 border-[#D4AF37]/50 bg-[#F4ECE0] shadow-xl overflow-hidden touch-canvas-surface ${
                isShortLandscape ? 'h-full min-h-0' : 'min-h-[390px] sm:min-h-[500px]'
              }`}
              onContextMenu={(e) => e.preventDefault()}
            >
              <Canvas
                shadows
                dpr={isTouchDevice ? [1, 1.5] : [1, 2]}
                camera={{ position: [0.35, 1.25, 3.1], fov: isShortLandscape ? 42 : 38, near: 0.1, far: 40 }}
              >
                <color attach="background" args={['#F5EFE4']} />
                <ambientLight intensity={0.85} color="#FFFDF9" />
                <hemisphereLight args={['#FFFBF2', '#DFD1BC', 0.9]} />
                <directionalLight
                  position={[3.5, 5.5, 4.5]}
                  intensity={1.2}
                  color="#FFF6E5"
                  castShadow
                  shadow-mapSize={isTouchDevice ? [512, 512] : [1024, 1024]}
                />
                <directionalLight position={[-3.5, 3.0, -3.0]} intensity={0.5} color="#E9F2FF" />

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

                  {/* Blender Luxury Chair (height 0.48m) shown during Sit preview */}
                  {previewAnim === 'sit' && (
                    <Suspense fallback={null}>
                      <BlenderLuxuryChair position={[0, 0, -0.02]} />
                    </Suspense>
                  )}

                  {/* Pixar-Style Modular Blender Avatar */}
                  <group position={[0, previewAnim === 'sit' ? 0.49 : 0, 0]}>
                    <ToonAvatar3D
                      config={config}
                      pose={previewAnim === 'sit' ? 'sit' : 'standing'}
                      isMoving={previewAnim === 'walk'}
                      animationOverride={previewAnim}
                      scale={1.0}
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
                  target={[0, 0.08, 0]}
                />
              </Canvas>

              <div
                className={`pointer-events-none absolute inline-flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur border border-[#D4AF37]/50 font-bold text-[#3D2F20] shadow-sm ${
                  isShortLandscape
                    ? 'top-2 left-2 px-2.5 py-0.5 text-[10px]'
                    : 'top-3.5 left-3.5 px-3.5 py-1.5 text-[13px]'
                }`}
              >
                <RotateCw
                  className={
                    isShortLandscape ? 'w-3 h-3 text-[#B8860B]' : 'w-4 h-4 text-[#B8860B]'
                  }
                />
                {isTouchDevice ? 'Putar 360° · Pinch' : 'Geser Putar 360° · Scroll Zoom'}
              </div>

              {/* 5 Native NLA Animation Previews */}
              <div
                className={`absolute left-1/2 -translate-x-1/2 inline-flex items-center gap-0.5 sm:gap-1 rounded-2xl bg-white/95 backdrop-blur border border-[#D4C3A8] shadow-lg ${
                  isShortLandscape ? 'bottom-2 p-1' : 'bottom-3.5 p-1.5'
                }`}
              >
                {(
                  [
                    { id: 'idle', label: 'Idle' },
                    { id: 'walk', label: 'Walk' },
                    { id: 'sit', label: 'Duduk' },
                    { id: 'wave', label: 'Wave' },
                    { id: 'celebrate', label: isShortLandscape ? 'Win' : 'Celebrate' },
                  ] as const
                ).map((anim) => (
                  <button
                    key={anim.id}
                    type="button"
                    onClick={() => setPreviewAnim(anim.id)}
                    className={`rounded-xl font-bold transition whitespace-nowrap ${
                      isShortLandscape ? 'px-2 py-1 text-[10px]' : 'px-3 py-1.5 text-xs'
                    } ${
                      previewAnim === anim.id
                        ? 'bg-[#241D15] text-[#FFFDF8] shadow'
                        : 'text-[#5C4B38] hover:bg-[#EFE6D6]'
                    }`}
                  >
                    {anim.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Customization Form */}
          <form
            onSubmit={handleSubmit}
            className={
              isShortLandscape
                ? 'w-[61%] min-w-0 h-full rounded-2xl border border-[#DFD2BC] bg-white/95 backdrop-blur-md shadow-xl flex flex-col overflow-hidden'
                : 'lg:col-span-7 rounded-3xl border border-[#DFD2BC] bg-white/95 backdrop-blur-md p-5 sm:p-6 shadow-xl flex flex-col justify-between gap-4'
            }
          >
            <div
              className={
                isShortLandscape
                  ? 'flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5'
                  : 'space-y-4 overflow-y-auto max-h-[58vh] pr-1'
              }
            >
              {/* Gender + Nickname + Randomize */}
              <div className="flex flex-wrap items-end gap-2">
                <div className="shrink-0">
                  <div
                    className={`font-extrabold uppercase tracking-wider text-[#5C4B38] ${
                      isShortLandscape ? 'text-[10px] mb-1' : 'text-[12px] mb-1.5'
                    }`}
                  >
                    Wajah / Gender
                  </div>
                  <div className="inline-flex rounded-xl bg-[#F4ECE0] border border-[#DFD2BC] p-1">
                    {(
                      [
                        { id: 'male', label: 'Pria' },
                        { id: 'female', label: 'Wanita' },
                      ] as const
                    ).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => handleGenderChange(g.id)}
                        className={`rounded-lg font-extrabold transition ${
                          isShortLandscape ? 'px-3 py-1 text-xs' : 'px-4 py-1.5 text-sm'
                        } ${
                          config.gender === g.id
                            ? 'bg-[#241D15] text-[#FFFDF8] shadow-sm'
                            : 'text-[#5A4835] hover:bg-white/70'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 min-w-[140px]">
                  <label
                    className={`flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-[#5C4B38] ${
                      isShortLandscape ? 'text-[10px] mb-1' : 'text-[12px] mb-1.5'
                    }`}
                  >
                    <User className="w-3.5 h-3.5 text-[#B8860B]" />
                    Nickname
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={20}
                    placeholder="Contoh: Budi, Sinta, RoyalAce"
                    className={`w-full rounded-xl bg-[#FAF6EE] border border-[#D4C3A8] font-semibold text-[#1E1710] placeholder:text-[#9C8B76] focus:outline-none focus:ring-2 focus:ring-[#D4AF37] ${
                      isShortLandscape ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-sm'
                    }`}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleRandomize}
                  className={`shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F5EBDA] hover:bg-[#ECDEC6] border border-[#D4AF37]/70 font-extrabold text-[#4E3811] transition shadow-sm ${
                    isShortLandscape ? 'px-3 py-1.5 text-xs min-h-[34px]' : 'px-4 py-2 text-sm min-h-[38px]'
                  }`}
                >
                  <Dices className="w-4 h-4 text-[#B8860B]" />
                  Acak
                </button>
              </div>

              {/* Sub-tabs */}
              <div
                className={`grid grid-cols-2 rounded-2xl bg-[#F4ECE0] border border-[#E2D4BC] ${
                  isShortLandscape ? 'gap-1 p-1' : 'gap-2 p-1.5'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveTab('parts')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-bold transition ${
                    isShortLandscape ? 'px-2 py-1 text-xs' : 'px-3 py-2 text-sm'
                  } ${
                    activeTab === 'parts'
                      ? 'bg-[#241D15] text-[#FFFDF8] shadow-md'
                      : 'text-[#5A4835] hover:bg-white/70'
                  }`}
                >
                  <Shirt className="w-4 h-4 shrink-0" />
                  Mix &amp; Match Modular
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('colors')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-bold transition ${
                    isShortLandscape ? 'px-2 py-1 text-xs' : 'px-3 py-2 text-sm'
                  } ${
                    activeTab === 'colors'
                      ? 'bg-[#241D15] text-[#FFFDF8] shadow-md'
                      : 'text-[#5A4835] hover:bg-white/70'
                  }`}
                >
                  <Palette className="w-4 h-4 shrink-0" />
                  Kustomisasi Warna
                </button>
              </div>

              {/* TAB 1: Blender Modular Slots */}
              {activeTab === 'parts' && (
                <div className={isShortLandscape ? 'space-y-2' : 'space-y-3'}>
                  {/* Hair */}
                  <div>
                    <div className={`font-extrabold uppercase tracking-wider text-[#5C4B38] ${isShortLandscape ? 'text-[10px] mb-1' : 'text-[12px] mb-1.5'}`}>
                      Rambut Sculpted
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {BLENDER_HAIR_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setConfig((p) => ({ ...p, hairId: opt.id as BlenderHairId }))}
                          className={`rounded-xl font-bold border transition ${
                            isShortLandscape ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-[13px]'
                          } ${
                            config.hairId === opt.id
                              ? 'bg-[#241D15] text-[#FFFDF8] border-[#241D15] shadow-sm'
                              : 'bg-[#FAF6EE] text-[#4A3B2B] border-[#DFD2BC] hover:bg-[#F2E9D8]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Top */}
                  <div>
                    <div className={`font-extrabold uppercase tracking-wider text-[#5C4B38] ${isShortLandscape ? 'text-[10px] mb-1' : 'text-[12px] mb-1.5'}`}>
                      Atasan / Baju
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {BLENDER_TOP_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setConfig((p) => ({ ...p, blenderTopId: opt.id as BlenderTopId }))}
                          className={`rounded-xl font-bold border transition ${
                            isShortLandscape ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-[13px]'
                          } ${
                            config.blenderTopId === opt.id
                              ? 'bg-[#1F4E8C] text-white border-[#1F4E8C] shadow-sm'
                              : 'bg-[#FAF6EE] text-[#4A3B2B] border-[#DFD2BC] hover:bg-[#F2E9D8]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Bottom */}
                  <div>
                    <div className={`font-extrabold uppercase tracking-wider text-[#5C4B38] ${isShortLandscape ? 'text-[10px] mb-1' : 'text-[12px] mb-1.5'}`}>
                      Bawahan / Celana
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {BLENDER_BOTTOM_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setConfig((p) => ({ ...p, blenderBottomId: opt.id as BlenderBottomId }))}
                          className={`rounded-xl font-bold border transition ${
                            isShortLandscape ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-[13px]'
                          } ${
                            config.blenderBottomId === opt.id
                              ? 'bg-[#1C6E52] text-white border-[#1C6E52] shadow-sm'
                              : 'bg-[#FAF6EE] text-[#4A3B2B] border-[#DFD2BC] hover:bg-[#F2E9D8]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Shoes + Accessories */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <div className={`font-extrabold uppercase tracking-wider text-[#5C4B38] ${isShortLandscape ? 'text-[10px] mb-1' : 'text-[12px] mb-1.5'}`}>
                        Sepatu
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {BLENDER_SHOES_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setConfig((p) => ({ ...p, blenderShoesId: opt.id as BlenderShoesId }))}
                            className={`rounded-xl font-bold border transition ${
                              isShortLandscape ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-[13px]'
                            } ${
                              config.blenderShoesId === opt.id
                                ? 'bg-[#9E621E] text-white border-[#9E621E] shadow-sm'
                                : 'bg-[#FAF6EE] text-[#4A3B2B] border-[#DFD2BC] hover:bg-[#F2E9D8]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className={`font-extrabold uppercase tracking-wider text-[#5C4B38] ${isShortLandscape ? 'text-[10px] mb-1' : 'text-[12px] mb-1.5'}`}>
                        Aksesoris Kepala
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {BLENDER_ACCESSORY_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setConfig((p) => ({ ...p, accessoryId: opt.id as BlenderAccessoryId }))}
                            className={`rounded-xl font-bold border transition ${
                              isShortLandscape ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
                            } ${
                              (config.accessoryId || 'none') === opt.id
                                ? 'bg-[#6B3FA0] text-white border-[#6B3FA0] shadow-sm'
                                : 'bg-[#FAF6EE] text-[#4A3B2B] border-[#DFD2BC] hover:bg-[#F2E9D8]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: Real-Time Color Swatches */}
              {activeTab === 'colors' && (
                <div
                  className={`grid grid-cols-1 sm:grid-cols-2 ${
                    isShortLandscape ? 'gap-2' : 'gap-3.5'
                  }`}
                >
                  {colorGroups.map((group) => (
                    <div
                      key={group.key}
                      className="rounded-2xl bg-[#FAF6EE] border border-[#E5D7BF] p-2.5"
                    >
                      <div
                        className={`font-extrabold uppercase tracking-wider text-[#5C4B38] ${
                          isShortLandscape ? 'text-[10px] mb-1' : 'text-[12px] mb-1.5'
                        }`}
                      >
                        {group.label}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {group.swatches.map((hex) => {
                          const currentVal = config.colors[group.key] || '';
                          const active = currentVal.toLowerCase() === hex.toLowerCase();
                          return (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => handleColorChange(group.key, hex)}
                              className={`${swatchSize} rounded-full border-2 transition transform ${
                                active
                                  ? 'border-[#B8860B] scale-110 ring-2 ring-[#D4AF37]/60'
                                  : 'border-[#D8CBB8] hover:scale-105'
                              }`}
                              style={{ backgroundColor: hex }}
                              aria-label={`${group.label} ${hex}`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer Action Buttons */}
            <div
              className={
                isShortLandscape
                  ? 'shrink-0 px-3 py-2 border-t border-[#ECE1CE] bg-white/95 flex items-center justify-between gap-2'
                  : 'pt-3 border-t border-[#ECE1CE] flex flex-col sm:flex-row items-center justify-between gap-3'
              }
            >
              {!isShortLandscape && (
                <p className="text-[12.5px] text-[#6E5C49] leading-snug">
                  Semua aset 3D Draco di-preload mulus sebelum masuk ke Grand Open-Plan Hall.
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
                      isShortLandscape ? 'px-3 py-2 text-xs min-h-[38px]' : 'px-4 py-2.5 text-sm'
                    }`}
                  >
                    <ArrowLeft className="w-4 h-4" />
                    {isShortLandscape ? 'Batal' : 'Batal / Kembali'}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submitting || (mode === 'entry' && !isConnected)}
                  className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1C6E52] to-[#13533D] hover:from-[#218160] hover:to-[#176449] disabled:opacity-50 disabled:cursor-not-allowed font-extrabold text-white shadow-lg transition ${
                    isShortLandscape
                      ? 'px-4 py-2 text-xs min-h-[40px]'
                      : 'px-6 py-3 text-sm sm:text-[15px]'
                  }`}
                >
                  {isModal ? (
                    <>
                      <Check className="w-4 h-4" />
                      {submitting ? 'Menyimpan...' : 'Simpan & Kembali'}
                    </>
                  ) : (
                    <>
                      <DoorOpen className="w-4 h-4" />
                      {submitting ? 'Memasuki Grand Hall...' : 'Masuk Grand Hall'}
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

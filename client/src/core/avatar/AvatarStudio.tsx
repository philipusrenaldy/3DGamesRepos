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
          ? 'fixed inset-0 z-50 flex items-center justify-center bg-[#1A1510]/60 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto'
          : 'relative w-full h-full overflow-y-auto bg-gradient-to-br from-[#FAF5EB] via-[#F3EADB] to-[#EADDC7] text-[#241D15]'
      }
    >
      <div
        className={
          isModal
            ? 'w-full max-w-6xl rounded-3xl border-2 border-[#D4AF37]/55 bg-[#FFFDF9] text-[#241D15] shadow-2xl overflow-hidden my-auto'
            : 'mx-auto max-w-7xl min-h-full px-4 sm:px-8 py-5 sm:py-8 flex flex-col justify-center'
        }
      >
        {/* Header */}
        <header
          className={`flex flex-wrap items-center justify-between gap-3 ${
            isModal
              ? 'px-6 py-4 border-b border-[#E5D7BE] bg-gradient-to-r from-[#FFFDF9] to-[#F5ECDC]'
              : 'mb-6'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#D4AF37] to-[#AE7F1E] text-white shadow-md">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#1E1710]">
                {isModal ? 'Edit Avatar 3D' : '3D Casino Lounge · Avatar Studio'}
              </h1>
              <p className="text-sm text-[#5C4B38] leading-snug mt-0.5">
                Rancang karakter Stylized Toon 3D, pilih pakaian, rambut, dan 2 slot aksesoris bebas bentrok
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isModal && (
              <>
                <div
                  className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-bold border ${
                    isConnected
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  {isConnected ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                  {isConnected ? 'Server Terhubung' : 'Menghubungkan...'}
                </div>
                {onlineCount !== undefined && (
                  <div className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-bold bg-white/90 border border-[#D4C3A8] text-[#3B2E20]">
                    <Users className="w-4 h-4 text-[#B8860B]" />
                    <span>
                      {onlineCount} Online{seatedSummary ? ` · ${seatedSummary}` : ''}
                    </span>
                  </div>
                )}
              </>
            )}

            {isModal && onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C3A8] bg-white hover:bg-[#F3E9D6] px-3.5 py-2 text-sm font-bold text-[#3B2E20] transition"
                aria-label="Kembali ke Lounge"
              >
                <X className="w-4 h-4" />
                Tutup
              </button>
            )}
          </div>
        </header>

        {/* Main Studio Grid */}
        <div
          className={`grid grid-cols-1 lg:grid-cols-12 gap-6 ${
            isModal ? 'p-5 sm:p-6 max-h-[82vh] overflow-y-auto' : ''
          }`}
        >
          {/* Left: 3D Interactive Bright Studio Preview */}
          <div className="lg:col-span-5 flex flex-col">
            <div
              className="relative flex-1 min-h-[380px] sm:min-h-[470px] rounded-3xl border-2 border-[#D4AF37]/50 bg-[#F4ECE0] shadow-xl overflow-hidden"
              onContextMenu={(e) => e.preventDefault()}
            >
              <Canvas
                shadows
                dpr={[1, 2]}
                camera={{ position: [0, 1.38, 3.3], fov: 38, near: 0.1, far: 40 }}
              >
                <color attach="background" args={['#F5EFE4']} />
                <ambientLight intensity={0.86} color="#FFFDF9" />
                <hemisphereLight args={['#FFFBF2', '#DFD1BC', 0.95]} />
                <directionalLight
                  position={[3.5, 5.5, 4.5]}
                  intensity={1.18}
                  color="#FFF6E5"
                  castShadow
                  shadow-mapSize={[1024, 1024]}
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
                    blur={2.1}
                    far={2.5}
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
              <div className="pointer-events-none absolute top-3.5 left-3.5 inline-flex items-center gap-2 rounded-full bg-white/92 backdrop-blur border border-[#D4AF37]/50 px-3.5 py-1.5 text-[13px] font-bold text-[#3D2F20] shadow-sm">
                <RotateCw className="w-4 h-4 text-[#B8860B]" />
                Geser Putar 360° · Scroll Zoom
              </div>

              {/* Preview Pose Switcher */}
              <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-2xl bg-white/95 backdrop-blur border border-[#D4C3A8] p-1.5 shadow-lg">
                {(
                  [
                    { id: 'idle', label: 'Berdiri' },
                    { id: 'walk', label: 'Berjalan' },
                    { id: 'seated', label: 'Duduk' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreviewPose(p.id)}
                    className={`rounded-xl px-4 py-1.5 text-[13px] font-bold transition ${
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

          {/* Right: Customization Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 rounded-3xl border border-[#DFD2BC] bg-white/95 backdrop-blur-md p-5 sm:p-6 shadow-xl flex flex-col justify-between gap-5"
          >
            <div className="space-y-5">
              {/* Nickname + Randomize */}
              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                <div className="flex-1">
                  <label className="flex items-center gap-1.5 text-[13px] font-extrabold uppercase tracking-wider text-[#5C4B38] mb-1.5">
                    <User className="w-4 h-4 text-[#B8860B]" />
                    Nickname Pemain
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={20}
                    placeholder="Contoh: Budi, Sinta, RoyalAce"
                    className="w-full rounded-xl bg-[#FAF6EE] border border-[#D4C3A8] px-4 py-2.5 text-[15px] font-semibold text-[#1E1710] placeholder:text-[#9C8B76] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleRandomize}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F5EBDA] hover:bg-[#ECDEC6] border border-[#D4AF37]/70 px-4 py-2.5 text-sm font-extrabold text-[#4E3811] transition shadow-sm"
                >
                  <Dices className="w-4 h-4 text-[#B8860B]" />
                  Acak Avatar
                </button>
              </div>

              {/* Category Tabs */}
              <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#F4ECE0] p-1.5 border border-[#E2D4BC]">
                {(
                  [
                    { id: 'face_hair', label: 'Wajah & Rambut', icon: Smile },
                    { id: 'outfit', label: 'Pakaian & Sepatu', icon: Shirt },
                    { id: 'accessories', label: 'Aksesoris (2 Slot)', icon: Glasses },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[13px] sm:text-sm font-bold transition ${
                        active
                          ? 'bg-[#241D15] text-[#FFFDF8] shadow-md'
                          : 'text-[#5A4835] hover:bg-white/70'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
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

            {/* Footer Action Buttons */}
            <div className="pt-4 border-t border-[#ECE1CE] flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-[13px] text-[#6E5C49] leading-snug">
                Avatar tersimpan otomatis di perangkat &amp; tampil real-time bagi pemain online.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
                {isModal && onCancel && (
                  <button
                    type="button"
                    onClick={onCancel}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#D4C3A8] bg-[#FAF6EE] hover:bg-[#EFE6D6] px-4 py-2.5 text-sm font-extrabold text-[#3D2F20] transition"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Batal / Kembali ke Lounge
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submitting || (mode === 'entry' && !isConnected)}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1C6E52] to-[#13533D] hover:from-[#218160] hover:to-[#176449] disabled:opacity-50 disabled:cursor-not-allowed px-6 py-3 text-sm sm:text-[15px] font-extrabold text-white shadow-lg transition"
                >
                  {isModal ? (
                    <>
                      <Check className="w-4 h-4" />
                      {submitting ? 'Menyimpan...' : 'Simpan & Masuk Lounge'}
                    </>
                  ) : (
                    <>
                      <DoorOpen className="w-4 h-4" />
                      {submitting ? 'Memasuki Lounge...' : 'Simpan & Masuk Lounge'}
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

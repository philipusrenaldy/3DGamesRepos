import React, { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import {
  Check,
  Dices,
  DoorOpen,
  RotateCw,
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
  AVATAR_SKIN_COLORS,
  AvatarConfig,
  FACE_EXPRESSIONS,
  generateRandomAvatarConfig,
  HAIR_STYLES,
  HEAD_ACCESSORIES,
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
          ? 'fixed inset-0 z-50 flex items-center justify-center bg-[#1F1A14]/55 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto'
          : 'relative w-full h-full overflow-y-auto bg-gradient-to-br from-[#F9F4EA] via-[#F2E9D8] to-[#E9DCC6] text-[#2C241B]'
      }
    >
      <div
        className={
          isModal
            ? 'w-full max-w-5xl rounded-3xl border border-[#D4AF37]/50 bg-[#FAF6EE] text-[#2C241B] shadow-2xl overflow-hidden my-auto'
            : 'mx-auto max-w-7xl min-h-full px-4 sm:px-8 py-5 sm:py-8 flex flex-col justify-center'
        }
      >
        {/* Header */}
        <header
          className={`flex flex-wrap items-center justify-between gap-3 ${
            isModal
              ? 'px-5 sm:px-6 py-4 border-b border-[#D4AF37]/30 bg-gradient-to-r from-[#FFFDF9] to-[#F4EBDC]'
              : 'mb-5'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#D4AF37] to-[#B08322] text-white shadow-md">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#241D15]">
                {isModal ? 'Edit Avatar 3D' : '3D Casino Lounge · Avatar Studio'}
              </h1>
              <p className="text-xs sm:text-sm text-[#6E5C49]">
                Kustomisasi karakter Stylized Toon 3D Anda sebelum masuk ke Bright Luxury Lounge
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isModal && (
              <>
                <div
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border ${
                    isConnected
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-amber-50 border-amber-300 text-amber-800'
                  }`}
                >
                  {isConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                  {isConnected ? 'Server Terhubung' : 'Menghubungkan...'}
                </div>
                {onlineCount !== undefined && (
                  <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold bg-white/80 border border-[#D8C7AC] text-[#4A3B2B]">
                    <Users className="w-3.5 h-3.5 text-[#B8860B]" />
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
                className="rounded-xl p-2 text-[#6E5C49] hover:bg-[#E8DEC8] transition"
                aria-label="Tutup studio avatar"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </header>

        {/* Main Studio Grid */}
        <div
          className={`grid grid-cols-1 lg:grid-cols-12 gap-5 ${
            isModal ? 'p-5 sm:p-6 max-h-[82vh] overflow-y-auto' : ''
          }`}
        >
          {/* Left: 3D Interactive Bright Studio Preview */}
          <div className="lg:col-span-5 flex flex-col">
            <div
              className="relative flex-1 min-h-[340px] sm:min-h-[430px] rounded-3xl border-2 border-[#D4AF37]/45 bg-[#F4ECE0] shadow-xl overflow-hidden"
              onContextMenu={(e) => e.preventDefault()}
            >
              <Canvas
                shadows
                dpr={[1, 2]}
                camera={{ position: [0, 1.35, 3.35], fov: 38, near: 0.1, far: 40 }}
              >
                <color attach="background" args={['#F5EFE4']} />
                <ambientLight intensity={0.85} color="#FFFDF9" />
                <hemisphereLight args={['#FFFBF2', '#DFD1BC', 0.95]} />
                <directionalLight
                  position={[3.5, 5.5, 4.5]}
                  intensity={1.15}
                  color="#FFF6E5"
                  castShadow
                  shadow-mapSize={[1024, 1024]}
                />
                <directionalLight position={[-3.5, 3.0, -3.0]} intensity={0.45} color="#E9F2FF" />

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
                  minDistance={2.2}
                  maxDistance={5.0}
                  minPolarAngle={0.45}
                  maxPolarAngle={Math.PI / 2.05}
                  target={[0, 0.08, 0]}
                />
              </Canvas>

              {/* Overlay Badge 360° */}
              <div className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-white/85 backdrop-blur border border-[#D4AF37]/40 px-3 py-1 text-[11px] font-bold text-[#5A4733] shadow-sm">
                <RotateCw className="w-3.5 h-3.5 text-[#B8860B]" />
                Geser untuk Putar 360°
              </div>

              {/* Preview Pose Switcher */}
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-2xl bg-white/90 backdrop-blur border border-[#D8C7AC] p-1 shadow-md">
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
                    className={`rounded-xl px-3 py-1 text-xs font-bold transition ${
                      previewPose === p.id
                        ? 'bg-[#2C241B] text-[#FFFDF8] shadow'
                        : 'text-[#6A5744] hover:bg-[#EFE6D6]'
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
            className="lg:col-span-7 rounded-3xl border border-[#DFD2BC] bg-white/85 backdrop-blur-md p-4 sm:p-6 shadow-xl flex flex-col justify-between gap-4"
          >
            <div className="space-y-4">
              {/* Nickname + Randomize */}
              <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
                <div className="flex-1">
                  <label className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#6E5A44] mb-1.5">
                    <User className="w-3.5 h-3.5 text-[#B8860B]" />
                    Nickname Pemain
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={20}
                    placeholder="Contoh: Budi, Sinta, RoyalAce"
                    className="w-full rounded-xl bg-[#FAF6EE] border border-[#D4C3A8] px-3.5 py-2.5 text-sm font-semibold text-[#241D15] placeholder:text-[#A5947E] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleRandomize}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F3E9D6] hover:bg-[#EBDAC0] border border-[#D4AF37]/60 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#5C4418] transition shadow-sm"
                >
                  <Dices className="w-4 h-4 text-[#B8860B]" />
                  Acak (Randomize)
                </button>
              </div>

              {/* Warna Kulit */}
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E5A44] mb-2">
                  Warna Kulit
                </div>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_SKIN_COLORS.map((hex) => {
                    const active = config.skinColor.toLowerCase() === hex.toLowerCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setConfig((c) => ({ ...c, skinColor: hex }))}
                        className={`h-8 w-8 rounded-full border-2 transition transform ${
                          active
                            ? 'border-[#B8860B] scale-110 ring-2 ring-[#D4AF37]/50'
                            : 'border-[#D8CBB8] hover:scale-105'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={`Warna kulit ${hex}`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Gaya & Warna Rambut */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E5A44] mb-1.5">
                    Gaya Rambut
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {HAIR_STYLES.map((style) => (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => setConfig((c) => ({ ...c, hairStyle: style.id }))}
                        className={`rounded-xl px-2.5 py-1.5 text-xs font-bold border transition ${
                          config.hairStyle === style.id
                            ? 'bg-[#2C241B] text-[#FFFDF8] border-[#2C241B] shadow-sm'
                            : 'bg-[#FAF6EE] text-[#5C4B38] border-[#DFD2BC] hover:bg-[#F2E9D8]'
                        }`}
                      >
                        {style.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E5A44] mb-1.5">
                    Warna Rambut
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {AVATAR_HAIR_COLORS.map((hex) => {
                      const active = config.hairColor.toLowerCase() === hex.toLowerCase();
                      return (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setConfig((c) => ({ ...c, hairColor: hex }))}
                          className={`h-7 w-7 rounded-full border-2 transition ${
                            active
                              ? 'border-[#B8860B] scale-110 ring-2 ring-[#D4AF37]/50'
                              : 'border-[#D8CBB8] hover:scale-105'
                          }`}
                          style={{ backgroundColor: hex }}
                          aria-label={`Warna rambut ${hex}`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Ekspresi Wajah & Aksesoris */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E5A44] mb-1.5">
                    Ekspresi Wajah
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {FACE_EXPRESSIONS.map((expr) => (
                      <button
                        key={expr.id}
                        type="button"
                        onClick={() => setConfig((c) => ({ ...c, faceExpression: expr.id }))}
                        className={`rounded-xl px-2.5 py-1.5 text-xs font-bold border transition ${
                          config.faceExpression === expr.id
                            ? 'bg-[#1C6E52] text-white border-[#1C6E52] shadow-sm'
                            : 'bg-[#FAF6EE] text-[#5C4B38] border-[#DFD2BC] hover:bg-[#F2E9D8]'
                        }`}
                      >
                        {expr.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E5A44] mb-1.5">
                    Aksesoris Kepala / Wajah
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {HEAD_ACCESSORIES.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setConfig((c) => ({ ...c, accessory: acc.id }))}
                        className={`rounded-xl px-2.5 py-1.5 text-xs font-bold border transition ${
                          config.accessory === acc.id
                            ? 'bg-[#B08322] text-white border-[#B08322] shadow-sm'
                            : 'bg-[#FAF6EE] text-[#5C4B38] border-[#DFD2BC] hover:bg-[#F2E9D8]'
                        }`}
                      >
                        {acc.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Pakaian & Celana */}
              <div className="space-y-3 pt-1 border-t border-[#ECE1CE]">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E5A44] mb-1.5">
                    Gaya Pakaian
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {OUTFIT_STYLES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setConfig((c) => ({ ...c, outfitStyle: st.id }))}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition ${
                          config.outfitStyle === st.id
                            ? 'bg-[#1F4E8C] text-white border-[#1F4E8C] shadow-sm'
                            : 'bg-[#FAF6EE] text-[#5C4B38] border-[#DFD2BC] hover:bg-[#F2E9D8]'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E5A44] mb-1.5">
                      Warna Pakaian
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {AVATAR_OUTFIT_COLORS.map((hex) => {
                        const active = config.outfitColor.toLowerCase() === hex.toLowerCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setConfig((c) => ({ ...c, outfitColor: hex }))}
                            className={`h-7 w-7 rounded-full border-2 transition ${
                              active
                                ? 'border-[#B8860B] scale-110 ring-2 ring-[#D4AF37]/50'
                                : 'border-[#D8CBB8] hover:scale-105'
                            }`}
                            style={{ backgroundColor: hex }}
                            aria-label={`Warna pakaian ${hex}`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E5A44] mb-1.5">
                      Warna Celana
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {AVATAR_PANTS_COLORS.map((hex) => {
                        const active = config.pantsColor.toLowerCase() === hex.toLowerCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setConfig((c) => ({ ...c, pantsColor: hex }))}
                            className={`h-7 w-7 rounded-full border-2 transition ${
                              active
                                ? 'border-[#B8860B] scale-110 ring-2 ring-[#D4AF37]/50'
                                : 'border-[#D8CBB8] hover:scale-105'
                            }`}
                            style={{ backgroundColor: hex }}
                            aria-label={`Warna celana ${hex}`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Submit Button */}
            <div className="pt-3 border-t border-[#ECE1CE] flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-[11px] text-[#7D6A56]">
                Profil avatar otomatis disimpan di perangkat &amp; terlihat oleh semua pemain online.
              </p>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                {isModal && onCancel && (
                  <button
                    type="button"
                    onClick={onCancel}
                    className="rounded-xl border border-[#D4C3A8] bg-[#FAF6EE] hover:bg-[#EFE6D6] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#5C4B38] transition"
                  >
                    Batal
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submitting || (mode === 'entry' && !isConnected)}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1C6E52] to-[#13533D] hover:from-[#218160] hover:to-[#176449] disabled:opacity-50 disabled:cursor-not-allowed px-6 py-3 text-sm font-extrabold text-white shadow-lg transition"
                >
                  {isModal ? (
                    <>
                      <Check className="w-4 h-4" />
                      {submitting ? 'Menyimpan...' : 'Simpan Avatar'}
                    </>
                  ) : (
                    <>
                      <DoorOpen className="w-4 h-4" />
                      {submitting ? 'Memasuki Lounge...' : 'Masuk Casino Lounge 3D'}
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

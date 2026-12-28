import React, { useState } from 'react';
import type { AvatarConfig } from '@3dgames/shared';
import { AvatarStudio } from '../avatar/AvatarStudio';
import { usePlatformStore } from '../usePlatformStore';

export const GameHub: React.FC = () => {
  const savedNickname = usePlatformStore((s) => s.savedNickname);
  const avatarConfig = usePlatformStore((s) => s.avatarConfig);
  const connectionStatus = usePlatformStore((s) => s.connectionStatus);
  const overview = usePlatformStore((s) => s.overview);
  const registerAndEnterHall = usePlatformStore((s) => s.registerAndEnterHall);

  const [submitting, setSubmitting] = useState(false);

  const handleEnterLounge = async (nickname: string, config: AvatarConfig) => {
    if (submitting) return;
    setSubmitting(true);
    await registerAndEnterHall(nickname, undefined, config);
    setSubmitting(false);
  };

  return (
    <AvatarStudio
      mode="entry"
      initialNickname={savedNickname}
      initialConfig={avatarConfig}
      isConnected={connectionStatus === 'connected'}
      onlineCount={overview?.totalPlayers}
      seatedSummary={
        overview ? `${overview.totalSeated}/${overview.maxSeats} Kursi Terisi` : undefined
      }
      submitting={submitting}
      onConfirm={handleEnterLounge}
    />
  );
};

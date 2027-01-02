import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { recordMatchResult } from '../../lib/firestoreService';
import { DebugOverlay } from './components/DebugOverlay';
import { GameHUD } from './components/GameHUD';
import { GestureOverlay } from './components/GestureOverlay';
import { MainMenu } from './components/MainMenu';
import {
  AchievementsModal,
  CalibrationModal,
  GameOverModal,
  HowToPlayModal,
  LevelCompleteModal,
  PauseMenu,
  SettingsModal,
  WardrobeModal,
} from './components/Modals';
import { GameEngine } from './game/GameEngine';
import { InputManager } from './input/InputManager';
import { ChickenPanicScene } from './three/ChickenPanicScene';
import type { EngineSnapshot, GestureSnapshot } from './types';

interface ChickenPanicGameProps {
  user: User;
  onBack: () => void;
}

type ActiveModal =
  | 'none'
  | 'howto'
  | 'settings'
  | 'achievements'
  | 'wardrobe'
  | 'calibration';

export function ChickenPanicGame({ user, onBack }: ChickenPanicGameProps) {
  const engine = useMemo(() => new GameEngine(), []);
  const inputManager = useMemo(() => new InputManager(), []);
  const [snap, setSnap] = useState<EngineSnapshot>(() => engine.getSnapshot());
  const [gesture, setGesture] = useState<GestureSnapshot>(() => inputManager.handTracking.getSnapshot());
  const [modal, setModal] = useState<ActiveModal>('none');
  const recordedRunRef = useRef<string>('');

  useEffect(() => {
    inputManager.attach();
    inputManager.handTracking.setOnSnapshot(setGesture);
    inputManager.handTracking.updateConfig({
      flapSensitivity: engine.settings.flapSensitivity,
      steeringSensitivity: engine.settings.steeringSensitivity,
      calibration: engine.settings.calibration,
    });
    const unsub = engine.subscribe(setSnap);

    return () => {
      unsub();
      inputManager.detach();
      engine.dispose();
    };
  }, [engine, inputManager]);

  // Keep gesture config synced with settings
  useEffect(() => {
    inputManager.handTracking.updateConfig({
      flapSensitivity: engine.settings.flapSensitivity,
      steeringSensitivity: engine.settings.steeringSensitivity,
      calibration: engine.settings.calibration,
    });
  }, [engine.settings.flapSensitivity, engine.settings.steeringSensitivity, engine.settings.calibration, inputManager]);

  // Log completed runs / game overs to Classicers match history & leaderboard
  useEffect(() => {
    if (snap.phase !== 'gameover' && snap.phase !== 'victory') return;
    const key = `${snap.phase}-${snap.levelId}-${snap.score}-${snap.distance}`;
    if (recordedRunRef.current === key || snap.score <= 0) return;
    recordedRunRef.current = key;

    void recordMatchResult({
      user,
      gameType: 'chickenpanic',
      mode: 'solo',
      difficulty: snap.difficulty.toLowerCase(),
      opponentName: `Level ${snap.levelId} · ${snap.levelName}`,
      result: snap.phase === 'victory' ? 'win' : 'loss',
      scoreLabel: `${snap.score.toLocaleString()} pts · ${snap.distance}m`,
      chickenPanicScore: snap.score,
    }).catch(() => {});
  }, [snap.phase, snap.levelId, snap.levelName, snap.score, snap.distance, snap.difficulty, user]);

  const handleToggleCamera = async () => {
    if (gesture.enabled) {
      inputManager.handTracking.stop();
      engine.setCameraActive(false);
      engine.updateSettings({ handTrackingEnabled: false });
    } else {
      const ok = await inputManager.handTracking.start();
      engine.setCameraActive(ok);
      engine.updateSettings({ handTrackingEnabled: ok });
    }
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-sky-500">
      <ChickenPanicScene
        engine={engine}
        inputManager={inputManager}
        onTapFlap={() => {
          if (snap.phase === 'playing') {
            engine.audio.unlock();
            inputManager.keyboard.triggerFlap();
          }
        }}
      />

      {snap.phase === 'menu' && (
        <MainMenu
          snap={snap}
          gesture={gesture}
          onPlay={() => {
            recordedRunRef.current = '';
            engine.startLevel(1, true);
          }}
          onOpenHowTo={() => setModal('howto')}
          onOpenSettings={() => setModal('settings')}
          onOpenAchievements={() => setModal('achievements')}
          onOpenWardrobe={() => setModal('wardrobe')}
          onOpenCalibration={() => setModal('calibration')}
          onToggleCamera={() => void handleToggleCamera()}
          onSelectDifficulty={(d) => engine.setDifficulty(d)}
          onBack={onBack}
        />
      )}

      {snap.phase === 'playing' && (
        <GameHUD
          snap={snap}
          gesture={gesture}
          onPause={() => engine.setPaused(true)}
          onLayEgg={() => inputManager.keyboard.triggerEgg()}
        />
      )}

      {snap.phase === 'paused' && (
        <PauseMenu
          onResume={() => engine.setPaused(false)}
          onRestart={() => {
            recordedRunRef.current = '';
            engine.startLevel(1, true);
          }}
          onSettings={() => setModal('settings')}
          onMenu={() => engine.returnToMenu()}
        />
      )}

      {snap.phase === 'gameover' && (
        <GameOverModal
          snap={snap}
          onRetry={() => {
            recordedRunRef.current = '';
            engine.startLevel(1, true);
          }}
          onMenu={() => engine.returnToMenu()}
        />
      )}

      {snap.phase === 'victory' && (
        <LevelCompleteModal
          snap={snap}
          isVictory
          onNext={() => engine.startLevel(1, true)}
          onReplay={() => {
            recordedRunRef.current = '';
            engine.startLevel(1, true);
          }}
          onMenu={() => engine.returnToMenu()}
        />
      )}

      <GestureOverlay
        inputManager={inputManager}
        gesture={gesture}
        visible={engine.settings.showWebcamPreview}
      />

      <DebugOverlay
        snap={snap}
        gesture={gesture}
        visible={engine.settings.showDebugOverlay}
      />

      {modal === 'howto' && <HowToPlayModal onClose={() => setModal('none')} />}

      {modal === 'settings' && (
        <SettingsModal
          settings={engine.settings}
          onChange={(p) => engine.updateSettings(p)}
          onToggleCamera={() => void handleToggleCamera()}
          onOpenCalibration={() => setModal('calibration')}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'calibration' && (
        <CalibrationModal
          gesture={gesture}
          calibration={engine.settings.calibration}
          onSave={(cal) => engine.updateSettings({ calibration: cal })}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'achievements' && (
        <AchievementsModal stats={engine.stats} onClose={() => setModal('none')} />
      )}

      {modal === 'wardrobe' && (
        <WardrobeModal
          selectedSkin={engine.settings.selectedSkin}
          stats={engine.stats}
          onSelect={(id) => engine.selectSkin(id)}
          onClose={() => setModal('none')}
        />
      )}
    </div>
  );
}

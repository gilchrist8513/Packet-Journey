import { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, Layers, Pause, Play, Radio, ScanSearch } from 'lucide-react';
import { BottomDock } from './components/BottomDock';
import { MissionTracker } from './components/MissionTracker';
import { PacketInspectorHUD } from './components/PacketInspectorHUD';
import { StageExplainer } from './components/StageExplainer';
import {
  ConnectionPhaseId,
  GUIDED_MISSIONS,
  MissionEventId,
  MissionStep,
  PHASE_MAP,
} from './data/connectionPhases';
import {
  HeaderLayerId,
  NETWORK_STAGES,
  ROLE_META,
  RoleId,
} from './data/networkStages';
import { audioEngine } from './scene/audio';
import {
  NetworkSceneEngine,
  SimulationSnapshot,
} from './scene/NetworkSceneEngine';

const STORAGE_KEY = 'packet-odyssey-progress-v2';
const LEGACY_STORAGE_KEY = 'packet-odyssey-progress-v1';

interface SavedProgress {
  mastered: Record<number, boolean>;
  deviceScore: { correct: number; blocked: number };
  completedSteps: Record<string, boolean>;
  completedMissions: Record<string, boolean>;
  completedPhases: Record<string, boolean>;
  activeMissionId: string;
}

const DEFAULT_PROGRESS: SavedProgress = {
  mastered: {},
  deviceScore: { correct: 0, blocked: 0 },
  completedSteps: {},
  completedMissions: {},
  completedPhases: {},
  activeMissionId: GUIDED_MISSIONS[0].id,
};

function loadProgress(): SavedProgress {
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<SavedProgress>;
      return {
        mastered: parsed.mastered || {},
        deviceScore: parsed.deviceScore || { correct: 0, blocked: 0 },
        completedSteps: parsed.completedSteps || {},
        completedMissions: parsed.completedMissions || {},
        completedPhases: parsed.completedPhases || {},
        activeMissionId: parsed.activeMissionId || GUIDED_MISSIONS[0].id,
      };
    }
    const rawV1 = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawV1) {
      const legacy = JSON.parse(rawV1) as Partial<SavedProgress>;
      return {
        ...DEFAULT_PROGRESS,
        mastered: legacy.mastered || {},
        deviceScore: legacy.deviceScore || { correct: 0, blocked: 0 },
      };
    }
    return DEFAULT_PROGRESS;
  } catch {
    return DEFAULT_PROGRESS;
  }
}

const INITIAL_SNAP: SimulationSnapshot = {
  role: 'topdown',
  activeStage: 0,
  progress: 0,
  playing: true,
  packetCamera: 'chase',
  packetIntegrity: 100,
  packetTtl: 64,
  packetEnergy: 100,
  packetBoosting: false,
  packetLane: 0,
  packetLayersActive: { http: false, tls: false, tcp: true, ip: true, eth: true },
  routeChoice: 'primary',
  shardsCollected: 0,
  hazardsHit: 0,
  journeyComplete: false,
  connectionPhase: 'syn',
  phaseDirection: 'outbound',
  roundTripComplete: false,
  severedLinks: {},
  layerFilter: 'all',
  timeSlow: false,
  timeFrozen: false,
  scannerActive: false,
  scannedInfo: null,
  toast: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NetworkSceneEngine | null>(null);

  const [snap, setSnap] = useState<SimulationSnapshot>(INITIAL_SNAP);
  const [rolePicked, setRolePicked] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [missionsOpen, setMissionsOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  const [saved, setSaved] = useState<SavedProgress>(() => loadProgress());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // ignore storage quota errors
    }
  }, [saved]);

  const handleStageClick = useCallback(() => {
    setGuideOpen(true);
  }, []);

  const handlePacketClick = useCallback(() => {
    setInspectorOpen(true);
  }, []);

  const recordMissionEvent = useCallback((event: MissionEventId) => {
    const phaseDoneId: ConnectionPhaseId | null =
      event === 'phase_syn_done'
        ? 'syn'
        : event === 'phase_syn_ack_done'
        ? 'syn_ack'
        : event === 'phase_200_done'
        ? 'http_200'
        : null;

    setSaved((prev) => {
      const nextPhases =
        phaseDoneId && !prev.completedPhases[phaseDoneId]
          ? { ...prev.completedPhases, [phaseDoneId]: true }
          : prev.completedPhases;

      if (prev.completedSteps[event]) {
        if (nextPhases === prev.completedPhases) return prev;
        return { ...prev, completedPhases: nextPhases };
      }

      const nextSteps = { ...prev.completedSteps, [event]: true };
      const nextMissions = { ...prev.completedMissions };
      let newlyCompletedMissionTitle: string | null = null;
      let matchedStepLabel: string | null = null;

      for (const m of GUIDED_MISSIONS) {
        const matchedStep = m.steps.find((s) => s.id === event);
        if (matchedStep) matchedStepLabel = matchedStep.label;
        if (!nextMissions[m.id] && m.steps.every((s) => nextSteps[s.id])) {
          nextMissions[m.id] = true;
          newlyCompletedMissionTitle = `Mission ${m.number} complete: ${m.title}`;
        }
      }

      if (newlyCompletedMissionTitle) {
        audioEngine.playMissionComplete();
        engineRef.current?.showToast(newlyCompletedMissionTitle);
      } else if (matchedStepLabel) {
        audioEngine.playMissionStep();
        engineRef.current?.showToast(`Goal complete: ${matchedStepLabel}`);
      }

      return {
        ...prev,
        completedPhases: nextPhases,
        completedSteps: nextSteps,
        completedMissions: nextMissions,
      };
    });
  }, []);

  useEffect(() => {
    const el = canvasMountRef.current;
    if (!el) return;
    const engine = new NetworkSceneEngine(
      el,
      (nextSnap) => setSnap(nextSnap),
      handleStageClick,
      handlePacketClick,
      recordMissionEvent
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleStageClick, handlePacketClick, recordMissionEvent]);

  // Trigger inspector-based mission goals automatically
  useEffect(() => {
    if (!inspectorOpen) return;
    if (snap.connectionPhase === 'ack') {
      recordMissionEvent('phase_ack_inspected');
    }
    if (snap.activeStage === 2) {
      recordMissionEvent('nat_inspected');
    }
    if (snap.phaseDirection === 'return') {
      recordMissionEvent('return_inspected');
    }
  }, [inspectorOpen, snap.connectionPhase, snap.activeStage, snap.phaseDirection, recordMissionEvent]);

  // Global ergonomic keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyH') setDockCollapsed((v) => !v);
      if (e.code === 'KeyG') setGuideOpen((v) => !v);
      if (e.code === 'KeyM') setMissionsOpen((v) => !v);
      if (e.code === 'KeyI') {
        setInspectorOpen((prev) => {
          const next = !prev;
          if (next) engineRef.current?.setTimeFrozen(true);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const launchRole = (role: RoleId) => {
    setRolePicked(true);
    engineRef.current?.setRole(role);
    setDockCollapsed(false);
    if (role === 'device') {
      engineRef.current?.selectStage(0);
    }
  };

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    audioEngine.setEnabled(next);
  };

  const handleMasterStage = (idx: number) => {
    setSaved((prev) => ({
      ...prev,
      mastered: { ...prev.mastered, [idx]: true },
    }));
    if (idx === 6) {
      recordMissionEvent('server_quiz_mastered');
    }
  };

  const handleDeviceResult = (ok: boolean, blocked: boolean, msg: string) => {
    if (ok) {
      setSaved((prev) => ({
        ...prev,
        deviceScore: {
          correct: prev.deviceScore.correct + 1,
          blocked: prev.deviceScore.blocked + (blocked ? 1 : 0),
        },
      }));
      if (snap.activeStage === 1) {
        recordMissionEvent('switch_handled');
      }
      if (blocked && snap.activeStage === 4) {
        recordMissionEvent('firewall_blocked');
      }
    }
    engineRef.current?.showToast(msg);
  };

  const handleJumpStep = (step: MissionStep) => {
    setRolePicked(true);
    setDockCollapsed(false);
    engineRef.current?.setRole(step.jumpRole);
    if (step.jumpPhase) {
      engineRef.current?.setConnectionPhase(step.jumpPhase, !step.openInspector);
    }
    engineRef.current?.selectStage(step.jumpStage);
    if (step.openInspector) {
      setInspectorOpen(true);
      engineRef.current?.setTimeFrozen(true);
    } else {
      engineRef.current?.setTimeFrozen(false);
    }
  };

  const handleResetProgress = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setSaved(DEFAULT_PROGRESS);
    engineRef.current?.resetJourney();
    engineRef.current?.showToast('Progress reset');
  };

  const activeStage = NETWORK_STAGES[snap.activeStage];
  const activePhase = PHASE_MAP[snap.connectionPhase];
  const masteredCount = Object.values(saved.mastered).filter(Boolean).length;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0d1420] text-[#e6edf5]">
      {/* Isolated Full-Bleed WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Interactive 3D computer networking simulation"
      />

      {/* Minimal Top-Left Brand Header (no side clutter, no pills) */}
      <header className="pointer-events-none fixed top-0 right-0 left-0 z-20 flex items-start justify-between gap-4 px-5 py-4">
        <div className="pointer-events-auto">
          <h1
            className="text-xl font-bold tracking-tight text-slate-100 whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Packet Odyssey
          </h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="whitespace-nowrap">{activeStage.index}. {activeStage.shortName}</span>
            {rolePicked && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className="font-mono font-medium whitespace-nowrap"
                  style={{ color: activePhase.accentHex }}
                >
                  {activePhase.label} · {activePhase.directionLabel}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums whitespace-nowrap">
              {masteredCount}/{NETWORK_STAGES.length} mastered
            </span>
            {rolePicked && snap.role === 'packet' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-sky-300 tabular-nums whitespace-nowrap">
                  Integrity {snap.packetIntegrity}%
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-amber-300 tabular-nums whitespace-nowrap">
                  TTL {snap.packetTtl}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Compact Top-Right Quick Actions: Freeze Time & Packet Inspector */}
        {rolePicked && (
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              onClick={() => engineRef.current?.toggleTimeFreeze()}
              aria-label={snap.timeFrozen ? 'Resume simulation time' : 'Pause simulation time'}
              className={`panel-surface flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                snap.timeFrozen
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'text-slate-100 hover:bg-slate-800'
              }`}
            >
              {snap.timeFrozen ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              <span>{snap.timeFrozen ? 'Resume' : 'Pause Time'}</span>
            </button>
            <button
              onClick={() => {
                setInspectorOpen((prev) => {
                  const next = !prev;
                  if (next) engineRef.current?.setTimeFrozen(true);
                  return next;
                });
              }}
              className={`panel-surface flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                inspectorOpen
                  ? 'border-sky-400/70 text-sky-200'
                  : 'text-slate-100 hover:bg-slate-800'
              }`}
            >
              <ScanSearch className="h-3.5 w-3.5" />
              <span>Inspect Packet</span>
            </button>
          </div>
        )}
      </header>

      {/* Non-blocking status toast (top-center, clears automatically) */}
      {snap.toast && (
        <div className="panel-surface pointer-events-none fixed top-16 left-1/2 z-30 -translate-x-1/2 rounded-lg px-3.5 py-1.5 text-xs font-medium text-slate-100 shadow-lg whitespace-nowrap">
          {snap.toast}
        </div>
      )}

      {/* Guided Missions Overlay (top-left, collapsible) */}
      {rolePicked && !inspectorOpen && (
        <MissionTracker
          activeMissionId={saved.activeMissionId}
          onSelectMission={(id) =>
            setSaved((prev) => ({ ...prev, activeMissionId: id }))
          }
          completedSteps={saved.completedSteps}
          completedMissions={saved.completedMissions}
          onJumpStep={handleJumpStep}
          onResetProgress={handleResetProgress}
          isOpen={missionsOpen}
          onToggleOpen={() => setMissionsOpen((v) => !v)}
        />
      )}

      {/* First-Person Signal Scanner readout (bottom-left above dock so it never overlaps Missions) */}
      {rolePicked && snap.role === 'firstperson' && snap.scannerActive && snap.scannedInfo && (
        <div className="panel-surface pointer-events-none fixed bottom-44 left-5 z-20 max-w-xs rounded-lg px-3.5 py-2.5 text-xs shadow-lg">
          <div className="font-semibold text-indigo-200">{snap.scannedInfo.title}</div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-400">{snap.scannedInfo.subtitle}</div>
          <div className="mt-1 font-mono text-[11px] text-slate-300 truncate">{snap.scannedInfo.detail}</div>
        </div>
      )}

      {/* Interactive Packet Inspector HUD (left edge, collapsible) */}
      <PacketInspectorHUD
        isOpen={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        stageIndex={snap.activeStage}
        connectionPhase={snap.connectionPhase}
        ttl={snap.packetTtl}
        integrity={snap.packetIntegrity}
        routeChoice={snap.routeChoice}
        timeFrozen={snap.timeFrozen}
        onToggleFreeze={() => engineRef.current?.toggleTimeFreeze()}
        layersActive={snap.packetLayersActive}
        onToggleLayer={(layer: HeaderLayerId) => engineRef.current?.togglePacketLayer(layer)}
      />

      {/* High-Quality Stage Explainer Drawer (right edge, collapsible) */}
      <StageExplainer
        stage={activeStage}
        isOpen={guideOpen}
        onClose={() => setGuideOpen(false)}
        onSelectStage={(idx) => engineRef.current?.selectStage(idx)}
        masteredStages={saved.mastered}
        onMasterStage={handleMasterStage}
        packetLayersActive={snap.packetLayersActive}
      />

      {/* Initial Bottom-Anchored Role Picker (keeps full 3D networking studio unobstructed!) */}
      {!rolePicked ? (
        <div className="fixed bottom-6 left-1/2 z-40 w-[min(920px,94vw)] -translate-x-1/2">
          <div className="panel-surface rounded-2xl p-4 shadow-2xl">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2
                  className="text-lg font-semibold text-slate-100"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Choose your role on the network
                </h2>
                <p className="text-xs text-slate-400">
                  Every role gives you distinct controls and abilities across the 7 stages from client to server.
                </p>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                Click any 3D node or packet anytime
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  { id: 'packet', icon: Radio },
                  { id: 'device', icon: Layers },
                  { id: 'topdown', icon: Compass },
                  { id: 'firstperson', icon: ScanSearch },
                ] as { id: RoleId; icon: typeof Radio }[]
              ).map(({ id, icon: Icon }) => {
                const meta = ROLE_META[id];
                return (
                  <button
                    key={id}
                    onClick={() => launchRole(id)}
                    className="group flex flex-col items-start rounded-xl border border-slate-700/45 bg-slate-900/75 p-3 text-left transition-colors hover:border-slate-500 hover:bg-slate-800/90"
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className="font-semibold text-slate-100 text-sm"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {meta.title}
                      </span>
                      <Icon className="h-4 w-4 shrink-0" style={{ color: meta.accent }} />
                    </div>
                    <p className="mt-1 text-xs text-slate-300">{meta.tagline}</p>
                    <p className="mt-2 text-[11px] leading-snug text-slate-400">
                      {meta.keyMechanic}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <BottomDock
          snap={snap}
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((v) => !v)}
          guideOpen={guideOpen}
          onToggleGuide={() => setGuideOpen((v) => !v)}
          missionsOpen={missionsOpen}
          onToggleMissions={() => setMissionsOpen((v) => !v)}
          soundOn={soundOn}
          onToggleSound={handleToggleSound}
          onRoleChange={(r) => engineRef.current?.setRole(r)}
          onSelectStage={(idx) => engineRef.current?.selectStage(idx)}
          onSelectPhase={(phase) => engineRef.current?.setConnectionPhase(phase, true)}
          completedPhases={saved.completedPhases}
          onTogglePlay={() => engineRef.current?.setPlaying(!snap.playing)}
          onReset={() => engineRef.current?.resetJourney()}
          onPacketLane={(lane) => engineRef.current?.setPacketLane(lane)}
          onBoost={() => engineRef.current?.triggerBoost()}
          onPing={() => engineRef.current?.triggerPing()}
          onTogglePacketShield={() =>
            engineRef.current?.togglePacketLayer(activeStage.packetRequiredHeader)
          }
          onPacketCam={(mode) => engineRef.current?.setPacketCamera(mode)}
          onRouteSelect={(choice) => engineRef.current?.setRouteChoice(choice)}
          onSpawnBurst={(kind) => engineRef.current?.spawnTrafficBurst(kind)}
          onTogglePrimaryCut={() => engineRef.current?.toggleSeverLink('link-5-6')}
          onLayerFilter={(f) => engineRef.current?.setLayerFilter(f)}
          onToggleTimeSlow={() => engineRef.current?.toggleTimeSlow()}
          onToggleScanner={() => engineRef.current?.toggleScanner()}
          deviceScore={saved.deviceScore}
          onDeviceResult={handleDeviceResult}
          onDeviceEffect={(kind) => engineRef.current?.triggerDeviceVisualEffect(kind)}
        />
      )}
    </div>
  );
}

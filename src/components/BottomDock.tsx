import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Pause,
  Play,
  Radar,
  RotateCcw,
  Shield,
  Target,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  LayerFilter,
  NETWORK_STAGES,
  ROLE_META,
  RoleId,
} from '../data/networkStages';
import { CONNECTION_PHASES, ConnectionPhaseId } from '../data/connectionPhases';
import { SimulationSnapshot } from '../scene/NetworkSceneEngine';
import { DeviceConsole } from './DeviceConsole';

interface BottomDockProps {
  snap: SimulationSnapshot;
  collapsed: boolean;
  onToggleCollapse: () => void;
  guideOpen: boolean;
  onToggleGuide: () => void;
  missionsOpen: boolean;
  onToggleMissions: () => void;
  soundOn: boolean;
  onToggleSound: () => void;
  onRoleChange: (role: RoleId) => void;
  onSelectStage: (idx: number) => void;
  onSelectPhase: (phase: ConnectionPhaseId) => void;
  completedPhases: Record<string, boolean>;
  onTogglePlay: () => void;
  onReset: () => void;
  onPacketLane: (lane: number) => void;
  onBoost: () => void;
  onPing: () => void;
  onTogglePacketShield: () => void;
  onPacketCam: (mode: 'chase' | 'firstperson') => void;
  onRouteSelect: (choice: 'primary' | 'backup') => void;
  onSpawnBurst: (kind: 'https' | 'dns' | 'malicious' | 'jumbo') => void;
  onTogglePrimaryCut: () => void;
  onLayerFilter: (f: LayerFilter) => void;
  onToggleTimeSlow: () => void;
  onToggleScanner: () => void;
  deviceScore: { correct: number; blocked: number };
  onDeviceResult: (ok: boolean, blocked: boolean, msg: string) => void;
  onDeviceEffect: (kind: 'allow' | 'drop' | 'dns' | 'pulse') => void;
}

export function BottomDock({
  snap,
  collapsed,
  onToggleCollapse,
  guideOpen,
  onToggleGuide,
  missionsOpen,
  onToggleMissions,
  soundOn,
  onToggleSound,
  onRoleChange,
  onSelectStage,
  onSelectPhase,
  completedPhases,
  onTogglePlay,
  onReset,
  onPacketLane,
  onBoost,
  onPing,
  onTogglePacketShield,
  onPacketCam,
  onRouteSelect,
  onSpawnBurst,
  onTogglePrimaryCut,
  onLayerFilter,
  onToggleTimeSlow,
  onToggleScanner,
  deviceScore,
  onDeviceResult,
  onDeviceEffect,
}: BottomDockProps) {
  const stage = NETWORK_STAGES[snap.activeStage];
  const primarySevered = Boolean(snap.severedLinks['link-5-6']);

  return (
    <div
      className="fixed bottom-4 left-1/2 z-40 flex w-[min(960px,95vw)] -translate-x-1/2 flex-col items-center transition-transform duration-300 ease-out"
      style={{
        transform: collapsed
          ? 'translate(-50%, calc(100% - 28px))'
          : 'translate(-50%, 0)',
      }}
    >
      {/* Collapse / Expand tab attached to top center */}
      <button
        onClick={onToggleCollapse}
        aria-label={collapsed ? 'Show controls' : 'Hide controls'}
        className="panel-surface -mb-px flex items-center gap-1.5 rounded-t-lg border-b-0 px-3 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:text-white whitespace-nowrap"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {/* Main Dock Container */}
      <div className="panel-surface w-full rounded-xl px-3.5 py-2.5 shadow-2xl">
        {/* Top Row: Roles | Stage Stepper | Utilities */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Role Switcher */}
          <div className="flex items-center gap-0.5 rounded-lg bg-slate-900/90 p-0.5">
            {(['packet', 'device', 'topdown', 'firstperson'] as RoleId[]).map((r) => {
              const active = snap.role === r;
              return (
                <button
                  key={r}
                  onClick={() => onRoleChange(r)}
                  className="rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: active ? ROLE_META[r].accent : 'transparent',
                    color: active ? '#08101c' : '#cbd5e1',
                  }}
                >
                  {ROLE_META[r].shortTitle}
                </button>
              );
            })}
          </div>

          {/* Stage Selector Pills (0..6) */}
          <div className="flex items-center gap-1 overflow-x-auto">
            {NETWORK_STAGES.map((st) => {
              const isActive = snap.activeStage === st.index;
              return (
                <button
                  key={st.id}
                  onClick={() => onSelectStage(st.index)}
                  title={`${st.index}. ${st.name}`}
                  className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-slate-100 text-slate-950'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  <span className="font-mono text-[11px] opacity-70">{st.index}</span>
                  <span className="ml-1 hidden sm:inline">{st.shortName}</span>
                </button>
              );
            })}
          </div>

          {/* Utility toggles */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={onToggleMissions}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                missionsOpen
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Target className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Missions</span>
            </button>
            <button
              onClick={onToggleGuide}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                guideOpen
                  ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Guide</span>
            </button>
            <button
              onClick={onToggleSound}
              aria-label={soundOn ? 'Mute sound' : 'Enable sound'}
              className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-800 text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
            >
              {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* Connection Phase Strip (TCP 3-way handshake + full HTTP round-trip) */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-700/35 pt-2">
          <div className="flex flex-wrap items-center gap-1">
            {CONNECTION_PHASES.map((p, idx) => {
              const active = snap.connectionPhase === p.id;
              const done = Boolean(completedPhases[p.id]);
              return (
                <div key={p.id} className="flex items-center gap-1">
                  <button
                    onClick={() => onSelectPhase(p.id)}
                    title={`${p.label} (${p.directionLabel}): ${p.summary}`}
                    className="flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-colors whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: active ? `${p.accentHex}26` : 'rgba(15, 23, 42, 0.72)',
                      border: active
                        ? `1px solid ${p.accentHex}`
                        : '1px solid rgba(148, 163, 184, 0.14)',
                      color: active ? p.accentHex : done ? '#e2e8f0' : '#94a3b8',
                    }}
                  >
                    {done && !active && <Check className="h-3 w-3 text-emerald-400" />}
                    <span>{p.shortLabel}</span>
                    <span className="opacity-70">{p.direction === 'outbound' ? '→' : '←'}</span>
                  </button>
                  {idx < CONNECTION_PHASES.length - 1 && (
                    <span aria-hidden="true" className="text-[10px] text-slate-600">
                      ·
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <span className="hidden md:inline font-mono text-[11px] text-slate-400 whitespace-nowrap">
            {CONNECTION_PHASES.find((p) => p.id === snap.connectionPhase)?.directionLabel}
            {snap.roundTripComplete ? ' · Round-trip complete' : ''}
          </span>
        </div>

        {/* Contextual Role-Specific Controls & Abilities */}
        {snap.role === 'packet' && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-700/40 pt-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={onTogglePlay}
                className="flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 whitespace-nowrap"
              >
                {snap.playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{snap.playing ? 'Pause' : 'Resume'}</span>
              </button>
              <button
                onClick={() => onPacketLane(snap.packetLane - 1)}
                aria-label="Steer left"
                className="flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Left</span>
              </button>
              <button
                onClick={() => onPacketLane(snap.packetLane + 1)}
                aria-label="Steer right"
                className="flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 whitespace-nowrap"
              >
                <span>Right</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={onBoost}
                className="flex items-center gap-1 rounded-md bg-sky-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 whitespace-nowrap"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Boost</span>
              </button>
              <button
                onClick={onTogglePacketShield}
                className="flex items-center gap-1 rounded-md bg-indigo-500/25 border border-indigo-400/40 px-2.5 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/35 whitespace-nowrap"
              >
                <Shield className="h-3.5 w-3.5" />
                <span>{stage.packetActionLabel}</span>
              </button>
              <button
                onClick={onPing}
                className="flex items-center gap-1 rounded-md bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30 whitespace-nowrap"
              >
                <Radar className="h-3.5 w-3.5" />
                <span>ICMP Ping</span>
              </button>
            </div>
            <div className="flex items-center gap-2 text-xs font-mono text-slate-300 tabular-nums whitespace-nowrap">
              <button
                onClick={() => onPacketCam(snap.packetCamera === 'chase' ? 'firstperson' : 'chase')}
                className="flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
              >
                <Eye className="h-3 w-3" />
                <span>{snap.packetCamera === 'chase' ? '1st-Person Cam' : 'Chase Cam'}</span>
              </button>
              <button
                onClick={onReset}
                aria-label="Restart packet journey"
                className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {snap.role === 'device' && (
          <DeviceConsole
            stageIndex={snap.activeStage}
            score={deviceScore}
            onResult={onDeviceResult}
            onVisualEffect={onDeviceEffect}
            onRouteSelect={onRouteSelect}
          />
        )}

        {snap.role === 'topdown' && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-700/40 pt-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-slate-400">Spawn:</span>
              <button onClick={() => onSpawnBurst('https')} className="rounded-md bg-sky-500/20 border border-sky-400/35 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/30 whitespace-nowrap">
                HTTPS Burst
              </button>
              <button onClick={() => onSpawnBurst('dns')} className="rounded-md bg-amber-500/20 border border-amber-400/35 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/30 whitespace-nowrap">
                DNS Query
              </button>
              <button onClick={() => onSpawnBurst('malicious')} className="rounded-md bg-red-500/20 border border-red-400/35 px-2.5 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/30 whitespace-nowrap">
                Rogue Probe
              </button>
              <button
                onClick={onTogglePrimaryCut}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  primarySevered
                    ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    : 'bg-red-500/85 text-white hover:bg-red-500'
                }`}
              >
                {primarySevered ? 'Restore Primary Link' : 'Cut Primary Fiber'}
              </button>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-900/90 p-0.5 text-xs">
              {(['all', 'l2', 'l3', 'l7'] as LayerFilter[]).map((f) => (
                <button
                  key={f}
                  onClick={() => onLayerFilter(f)}
                  className={`rounded-md px-2 py-1 font-medium whitespace-nowrap ${
                    snap.layerFilter === f ? 'bg-slate-200 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {f === 'all' ? 'All Layers' : f.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        )}

        {snap.role === 'firstperson' && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-700/40 pt-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span>Move: <strong className="font-mono text-slate-100">WASD</strong></span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>Height: <strong className="font-mono text-slate-100">Q / E</strong></span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>Drag to look</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={onToggleTimeSlow}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  snap.timeSlow
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                {snap.timeSlow ? 'Resume Speed' : 'Time Slow-Mo (T)'}
              </button>
              <button
                onClick={onToggleScanner}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  snap.scannerActive
                    ? 'bg-indigo-400 text-slate-950'
                    : 'bg-indigo-500/25 border border-indigo-400/40 text-indigo-200 hover:bg-indigo-500/35'
                }`}
              >
                {snap.scannerActive ? 'Stop Scanner' : 'Signal Scanner (F)'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

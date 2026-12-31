import { useState } from 'react';
import { Check, ChevronDown, ChevronRight, ChevronUp, Compass, RotateCcw, Target } from 'lucide-react';
import { GUIDED_MISSIONS, MissionStep } from '../data/connectionPhases';

interface MissionTrackerProps {
  activeMissionId: string;
  onSelectMission: (id: string) => void;
  completedSteps: Record<string, boolean>;
  completedMissions: Record<string, boolean>;
  onJumpStep: (step: MissionStep) => void;
  onResetProgress: () => void;
  isOpen: boolean;
  onToggleOpen: () => void;
}

export function MissionTracker({
  activeMissionId,
  onSelectMission,
  completedSteps,
  completedMissions,
  onJumpStep,
  onResetProgress,
  isOpen,
  onToggleOpen,
}: MissionTrackerProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const mission =
    GUIDED_MISSIONS.find((m) => m.id === activeMissionId) || GUIDED_MISSIONS[0];
  const missionDoneCount = GUIDED_MISSIONS.filter((m) => completedMissions[m.id]).length;
  const activeDone = Boolean(completedMissions[mission.id]);
  const nextMission = GUIDED_MISSIONS.find((m) => !completedMissions[m.id] && m.id !== mission.id);

  if (!isOpen) {
    return (
      <button
        onClick={onToggleOpen}
        aria-label="Open guided missions"
        className="panel-surface fixed top-20 left-5 z-20 flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
      >
        <Target className="h-3.5 w-3.5 text-amber-300" />
        <span>Missions</span>
        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
          {missionDoneCount}/{GUIDED_MISSIONS.length}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>
    );
  }

  return (
    <section
      aria-label="Guided networking missions"
      className="panel-surface fixed top-20 left-5 z-20 flex w-[min(330px,90vw)] flex-col rounded-xl shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-700/40 px-3.5 pt-3 pb-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <span className="text-amber-300 font-medium">Mission {mission.number}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {missionDoneCount}/{GUIDED_MISSIONS.length} complete
            </span>
          </div>
          <h2
            className="mt-0.5 truncate text-sm font-semibold text-slate-100"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {mission.title}
          </h2>
        </div>
        <button
          onClick={onToggleOpen}
          aria-label="Collapse guided missions"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
        >
          <ChevronUp className="h-4 w-4" />
        </button>
      </div>

      {/* Mission Selector Tabs (1..5) */}
      <div className="flex items-center gap-1 border-b border-slate-700/35 px-3.5 py-1.5">
        {GUIDED_MISSIONS.map((m) => {
          const isCurrent = m.id === mission.id;
          const isDone = Boolean(completedMissions[m.id]);
          return (
            <button
              key={m.id}
              onClick={() => onSelectMission(m.id)}
              title={`Mission ${m.number}: ${m.title}`}
              className={`flex flex-1 items-center justify-center gap-1 rounded-md py-1 font-mono text-[11px] font-medium transition-colors ${
                isCurrent
                  ? 'bg-slate-100 text-slate-950'
                  : isDone
                  ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                  : 'bg-slate-900/70 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              <span>{m.number}</span>
              {isDone && !isCurrent && <Check className="h-2.5 w-2.5" />}
            </button>
          );
        })}
      </div>

      {/* Steps */}
      <div className="space-y-2 px-3.5 py-3 text-xs">
        <p className="text-[11px] leading-relaxed text-slate-400">{mission.summary}</p>
        <ul className="space-y-1.5">
          {mission.steps.map((step) => {
            const done = Boolean(completedSteps[step.id]);
            return (
              <li
                key={step.id}
                className="rounded-lg border px-2.5 py-2 transition-colors"
                style={{
                  borderColor: done
                    ? 'rgba(16, 185, 129, 0.35)'
                    : 'rgba(148, 163, 184, 0.16)',
                  backgroundColor: done
                    ? 'rgba(16, 185, 129, 0.08)'
                    : 'rgba(15, 23, 42, 0.55)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                        done
                          ? 'border-emerald-400 bg-emerald-500/25 text-emerald-300'
                          : 'border-slate-600 text-transparent'
                      }`}
                    >
                      <Check className="h-3 w-3" />
                    </span>
                    <div className="min-w-0">
                      <div className={done ? 'text-emerald-200 line-through opacity-85' : 'text-slate-200 font-medium'}>
                        {step.label}
                      </div>
                      {!done && (
                        <div className="mt-0.5 text-[11px] text-slate-400 leading-snug">
                          {step.hint}
                        </div>
                      )}
                    </div>
                  </div>
                  {!done && (
                    <button
                      onClick={() => onJumpStep(step)}
                      className="flex shrink-0 items-center gap-0.5 rounded bg-slate-800 px-1.5 py-1 text-[10px] font-medium text-sky-300 transition-colors hover:bg-slate-700 whitespace-nowrap"
                    >
                      <Compass className="h-3 w-3" />
                      <span>Go</span>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {activeDone && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-400/35 bg-emerald-500/12 px-2.5 py-2 text-[11px] text-emerald-200">
            <span className="font-medium">Mission complete</span>
            {nextMission && (
              <button
                onClick={() => onSelectMission(nextMission.id)}
                className="flex items-center gap-1 rounded bg-emerald-400 px-2 py-1 text-[11px] font-semibold text-slate-950 hover:bg-emerald-300 whitespace-nowrap"
              >
                <span>Next</span>
                <ChevronRight className="h-3 w-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Footer reset */}
      <div className="flex items-center justify-between border-t border-slate-700/35 px-3.5 py-2 text-[11px]">
        <span className="text-slate-500">Saved offline in browser</span>
        {!confirmReset ? (
          <button
            onClick={() => setConfirmReset(true)}
            className="flex items-center gap-1 text-slate-400 transition-colors hover:text-slate-200 whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onResetProgress();
                setConfirmReset(false);
              }}
              className="font-medium text-red-300 hover:text-red-200 whitespace-nowrap"
            >
              Confirm
            </button>
            <button
              onClick={() => setConfirmReset(false)}
              className="text-slate-400 hover:text-slate-200 whitespace-nowrap"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

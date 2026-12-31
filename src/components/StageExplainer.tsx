import { useEffect, useState } from 'react';
import { Check, ChevronRight, Terminal, X } from 'lucide-react';
import {
  HEADER_LAYERS,
  HeaderLayerId,
  NETWORK_STAGES,
  NetworkStage,
} from '../data/networkStages';

interface StageExplainerProps {
  stage: NetworkStage;
  isOpen: boolean;
  onClose: () => void;
  onSelectStage: (idx: number) => void;
  masteredStages: Record<number, boolean>;
  onMasterStage: (idx: number) => void;
  packetLayersActive?: Record<HeaderLayerId, boolean>;
}

export function StageExplainer({
  stage,
  isOpen,
  onClose,
  onSelectStage,
  masteredStages,
  onMasterStage,
  packetLayersActive,
}: StageExplainerProps) {
  const [selectedOption, setSelectedOption] = useState<number | null>(null);

  useEffect(() => {
    setSelectedOption(null);
  }, [stage.index]);

  if (!isOpen) return null;

  const isCorrect = selectedOption === stage.quiz.correctIndex;
  const layerOrder: HeaderLayerId[] = ['eth', 'ip', 'tcp', 'tls', 'http'];

  return (
    <aside
      aria-label="Stage explainer guide"
      className="panel-surface fixed top-16 right-4 bottom-28 z-30 flex w-[min(368px,92vw)] flex-col rounded-xl shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-700/40 px-4 pt-4 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span style={{ color: stage.accentHex }}>Stage {stage.index}</span>
            <span aria-hidden="true">·</span>
            <span>{stage.osiLayer}</span>
            {masteredStages[stage.index] && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-400">Mastered</span>
              </>
            )}
          </div>
          <h2
            className="mt-1 truncate text-lg font-semibold text-slate-100"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {stage.name}
          </h2>
          <p className="text-xs text-slate-400">{stage.subtitle}</p>
        </div>
        <button
          onClick={onClose}
          aria-label="Close stage guide"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="hud-scroll flex-1 space-y-5 overflow-y-auto px-4 py-4 text-sm leading-relaxed text-slate-300">
        {/* Core Mental Model */}
        <section>
          <p>{stage.summary}</p>
          <p className="mt-2.5 text-xs leading-relaxed text-slate-400">
            <span className="font-semibold text-slate-300">Analogy: </span>
            {stage.analogy}
          </p>
        </section>

        {/* Encapsulation Frame Anatomy */}
        <section className="border-t border-slate-700/35 pt-4">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200">Packet frame anatomy</span>
            <span className="font-mono text-slate-400">{stage.ipLabel}</span>
          </div>
          <div className="space-y-1.5">
            {layerOrder.map((id) => {
              const spec = HEADER_LAYERS[id];
              const isHighlighted = stage.packetRequiredHeader === id;
              const isWrapped = packetLayersActive ? packetLayersActive[id] : true;
              return (
                <div
                  key={id}
                  className="flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors"
                  style={{
                    backgroundColor: isHighlighted
                      ? 'rgba(30, 41, 59, 0.95)'
                      : 'rgba(15, 23, 42, 0.55)',
                    border: isHighlighted
                      ? `1px solid ${spec.color}`
                      : '1px solid rgba(148, 163, 184, 0.14)',
                    opacity: isWrapped ? 1 : 0.45,
                  }}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="font-mono font-semibold"
                      style={{ color: spec.color }}
                    >
                      {spec.label}
                    </span>
                    <span className="text-slate-400">{spec.osi}</span>
                    <span className="truncate font-mono text-[11px] text-slate-300">
                      {spec.sampleField}
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-400">
                    {isWrapped ? (isHighlighted ? 'Focus' : 'Active') : 'Off'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Step-by-step operations */}
        <section className="border-t border-slate-700/35 pt-4">
          <h3 className="mb-2 text-xs font-semibold text-slate-200">What happens at this node</h3>
          <ol className="space-y-2 text-xs text-slate-300">
            {stage.keySteps.map((step, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Real-world CLI inspection */}
        <section className="border-t border-slate-700/35 pt-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Terminal className="h-3.5 w-3.5 text-slate-400" />
            <span>Try this on a real computer</span>
          </div>
          <div className="rounded-lg bg-[#090e18] p-2.5 font-mono text-[11px]">
            <div className="text-sky-300">$ {stage.cliCommand}</div>
            <pre className="mt-1.5 whitespace-pre-wrap text-slate-400">{stage.cliOutput}</pre>
          </div>
        </section>

        {/* Quick Check Quiz */}
        <section className="border-t border-slate-700/35 pt-4">
          <h3 className="mb-2 text-xs font-semibold text-slate-200">Quick check</h3>
          <p className="mb-2.5 text-xs text-slate-300">{stage.quiz.question}</p>
          <div className="space-y-1.5">
            {stage.quiz.options.map((opt, idx) => {
              const chosen = selectedOption === idx;
              const rightOpt = idx === stage.quiz.correctIndex;
              let border = 'rgba(148, 163, 184, 0.18)';
              let bg = 'rgba(15, 23, 42, 0.65)';
              if (selectedOption !== null && rightOpt) {
                border = 'rgba(16, 185, 129, 0.7)';
                bg = 'rgba(16, 185, 129, 0.14)';
              } else if (chosen && !rightOpt) {
                border = 'rgba(239, 68, 68, 0.7)';
                bg = 'rgba(239, 68, 68, 0.14)';
              }
              return (
                <button
                  key={idx}
                  onClick={() => {
                    setSelectedOption(idx);
                    if (idx === stage.quiz.correctIndex) {
                      onMasterStage(stage.index);
                    }
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-xs text-slate-200 transition-colors hover:bg-slate-800/80"
                  style={{ border: `1px solid ${border}`, backgroundColor: bg }}
                >
                  <span>{opt}</span>
                  {selectedOption !== null && rightOpt && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  )}
                </button>
              );
            })}
          </div>
          {selectedOption !== null && (
            <p className={`mt-2 text-xs ${isCorrect ? 'text-emerald-300' : 'text-amber-300'}`}>
              {isCorrect ? 'Correct — ' : 'Close — '}
              {stage.quiz.explanation}
            </p>
          )}
        </section>
      </div>

      {/* Footer next stage navigation */}
      <div className="flex items-center justify-between border-t border-slate-700/40 px-4 py-2.5 text-xs">
        <span className="font-mono text-slate-400 tabular-nums">
          {stage.index + 1} / {NETWORK_STAGES.length}
        </span>
        {stage.index < NETWORK_STAGES.length - 1 ? (
          <button
            onClick={() => onSelectStage(stage.index + 1)}
            className="flex items-center gap-1 rounded-md bg-slate-800 px-3 py-1.5 font-medium text-slate-100 transition-colors hover:bg-slate-700 whitespace-nowrap"
          >
            <span>Next: {NETWORK_STAGES[stage.index + 1].shortName}</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            onClick={() => onSelectStage(0)}
            className="flex items-center gap-1 rounded-md bg-emerald-600/25 px-3 py-1.5 font-medium text-emerald-300 transition-colors hover:bg-emerald-600/35 whitespace-nowrap"
          >
            <span>Restart at Client</span>
          </button>
        )}
      </div>
    </aside>
  );
}

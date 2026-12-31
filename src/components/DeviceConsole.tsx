import { useEffect, useState } from 'react';
import {
  DeviceTrafficItem,
  generateTrafficQueue,
  HEADER_LAYERS,
  HeaderLayerId,
  NETWORK_STAGES,
} from '../data/networkStages';

interface DeviceConsoleProps {
  stageIndex: number;
  score: { correct: number; blocked: number };
  onResult: (ok: boolean, blocked: boolean, msg: string) => void;
  onVisualEffect: (kind: 'allow' | 'drop' | 'dns' | 'pulse') => void;
  onRouteSelect: (choice: 'primary' | 'backup') => void;
}

export function DeviceConsole({
  stageIndex,
  score,
  onResult,
  onVisualEffect,
  onRouteSelect,
}: DeviceConsoleProps) {
  const stage = NETWORK_STAGES[stageIndex];
  const [queue, setQueue] = useState<DeviceTrafficItem[]>(() => generateTrafficQueue(stageIndex));
  const [qIdx, setQIdx] = useState(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [encapState, setEncapState] = useState<Record<HeaderLayerId, boolean>>({
    http: true,
    tls: false,
    tcp: false,
    ip: false,
    eth: false,
  });

  useEffect(() => {
    setQueue(generateTrafficQueue(stageIndex));
    setQIdx(0);
    setFeedback(null);
    setEncapState({ http: true, tls: false, tcp: false, ip: false, eth: false });
  }, [stageIndex]);

  const item = queue[qIdx % queue.length];

  const advance = () => {
    setQIdx((prev) => prev + 1);
  };

  const evaluateAction = (action: string, isDrop = false) => {
    const ok = action === item.expectedAction;
    if (ok) {
      setFeedback({ ok: true, text: `Verified: ${item.reason}` });
      onVisualEffect(isDrop ? 'drop' : action === 'recurse' ? 'dns' : 'allow');
      onResult(true, isDrop && item.isMalicious, `${stage.shortName}: ${item.label} handled`);
      if (action === 'primary' || action === 'backup') onRouteSelect(action);
      advance();
    } else {
      setFeedback({ ok: false, text: `Check header: ${item.reason}` });
      onVisualEffect('drop');
      onResult(false, false, `Mismatch on ${item.label}`);
    }
  };

  const handleSpecialAbility = () => {
    onVisualEffect(stageIndex === 3 ? 'dns' : 'pulse');
    if (stageIndex === 0) {
      setEncapState({ http: true, tls: true, tcp: true, ip: true, eth: true });
      setFeedback({ ok: true, text: 'Auto-Stack latched all 5 headers — ready to transmit.' });
    } else if (stageIndex === 1) {
      setFeedback({ ok: true, text: 'CAM Table learned unknown MACs — broadcast flooding minimized.' });
      onResult(true, false, 'CAM table refreshed');
    } else if (stageIndex === 2) {
      setFeedback({ ok: true, text: 'NAT pool renewed — 1,024 ephemeral ports cleared for LAN hosts.' });
      onResult(true, false, 'NAT pool renewed');
    } else if (stageIndex === 3) {
      setFeedback({ ok: true, text: 'Cache warmed from Root/TLD — next lookup is an instant hit.' });
      onResult(true, false, 'DNS cache warmed');
    } else if (stageIndex === 4) {
      setFeedback({ ok: true, text: 'Lockdown Pulse swept the edge queue and dropped rogue probes.' });
      onResult(true, true, 'Lockdown pulse cleared probes');
      advance();
    } else if (stageIndex === 5) {
      setFeedback({ ok: true, text: 'ECMP Load Balance split traffic across Primary and Backup trunks.' });
      onResult(true, false, 'ECMP balancing active');
    } else {
      setFeedback({ ok: true, text: 'HTTP/2 Multiplexing cleared queued requests over one TLS stream.' });
      onResult(true, false, 'HTTP/2 batch served');
      advance();
    }
  };

  const handleTransmitClient = () => {
    const allReady = Object.values(encapState).every(Boolean);
    if (allReady) {
      setFeedback({ ok: true, text: 'Frame dispatched with full HTTP → TLS → TCP → IP → ETH stack.' });
      onVisualEffect('allow');
      onResult(true, false, 'Frame encapsulated & transmitted');
      setEncapState({ http: true, tls: false, tcp: false, ip: false, eth: false });
      advance();
    } else {
      setFeedback({ ok: false, text: 'Missing headers — toggle all 5 layers or click Auto-Stack.' });
      onVisualEffect('drop');
    }
  };

  return (
    <div className="flex flex-col gap-2 pt-2 border-t border-slate-700/40">
      {/* Compact inspected packet header row */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-semibold text-amber-300 whitespace-nowrap">{item.label}</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="font-mono text-slate-300 tabular-nums whitespace-nowrap">
            {item.srcIp}:{item.srcPort || '*'} → {item.dstIp}:{item.dstPort || '*'}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="font-mono text-slate-400 tabular-nums whitespace-nowrap">
            TTL {item.ttl} · {item.flags}
          </span>
          {stageIndex === 1 && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="font-mono text-sky-300 whitespace-nowrap">Dst MAC {item.macDst}</span>
            </>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
          <span>Handled {score.correct}</span>
          <span aria-hidden="true">·</span>
          <span>Blocked {score.blocked}</span>
        </div>
      </div>

      {/* Role-specific device actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {stageIndex === 0 && (
            <>
              {(['http', 'tls', 'tcp', 'ip', 'eth'] as HeaderLayerId[]).map((id) => (
                <button
                  key={id}
                  onClick={() => setEncapState((s) => ({ ...s, [id]: !s[id] }))}
                  className="rounded-md px-2.5 py-1.5 font-mono text-xs font-medium transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: encapState[id] ? 'rgba(56,189,248,0.2)' : 'rgba(30,41,59,0.75)',
                    border: encapState[id] ? `1px solid ${HEADER_LAYERS[id].color}` : '1px solid rgba(148,163,184,0.2)',
                    color: encapState[id] ? HEADER_LAYERS[id].color : '#94a3b8',
                  }}
                >
                  {HEADER_LAYERS[id].label}
                </button>
              ))}
              <button
                onClick={handleTransmitClient}
                className="rounded-md bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap"
              >
                Transmit Frame
              </button>
            </>
          )}

          {stageIndex === 1 && (
            <>
              <button onClick={() => evaluateAction('port1')} className="rounded-md bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 whitespace-nowrap">
                Port 1 · Router
              </button>
              <button onClick={() => evaluateAction('port2')} className="rounded-md bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 whitespace-nowrap">
                Port 2 · NAS
              </button>
              <button onClick={() => evaluateAction('flood')} className="rounded-md bg-amber-500/20 border border-amber-400/40 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/30 whitespace-nowrap">
                Flood Broadcast
              </button>
            </>
          )}

          {stageIndex === 2 && (
            <>
              <button onClick={() => evaluateAction('nat')} className="rounded-md bg-emerald-500/20 border border-emerald-400/40 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30 whitespace-nowrap">
                Bind NAT & Forward
              </button>
              <button onClick={() => evaluateAction('drop', true)} className="rounded-md bg-red-500/20 border border-red-400/40 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/30 whitespace-nowrap">
                Drop Expired TTL
              </button>
            </>
          )}

          {stageIndex === 3 && (
            <>
              <button onClick={() => evaluateAction('cache')} className="rounded-md bg-emerald-500/20 border border-emerald-400/40 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30 whitespace-nowrap">
                Serve Cache
              </button>
              <button onClick={() => evaluateAction('recurse')} className="rounded-md bg-sky-500/20 border border-sky-400/40 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/30 whitespace-nowrap">
                Recursive Lookup
              </button>
            </>
          )}

          {stageIndex === 4 && (
            <>
              <button onClick={() => evaluateAction('allow')} className="rounded-md bg-emerald-500/20 border border-emerald-400/40 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30 whitespace-nowrap">
                Allow Packet
              </button>
              <button onClick={() => evaluateAction('drop', true)} className="rounded-md bg-red-500/20 border border-red-400/40 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/30 whitespace-nowrap">
                Drop Probe
              </button>
            </>
          )}

          {stageIndex === 5 && (
            <>
              <button onClick={() => evaluateAction('primary')} className="rounded-md bg-emerald-500/20 border border-emerald-400/40 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30 whitespace-nowrap">
                Primary Fiber (18ms)
              </button>
              <button onClick={() => evaluateAction('backup')} className="rounded-md bg-amber-500/20 border border-amber-400/40 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/30 whitespace-nowrap">
                Backup Ring (42ms)
              </button>
            </>
          )}

          {stageIndex === 6 && (
            <>
              <button onClick={() => evaluateAction('200')} className="rounded-md bg-emerald-500/20 border border-emerald-400/40 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30 whitespace-nowrap">
                200 OK
              </button>
              <button onClick={() => evaluateAction('404')} className="rounded-md bg-amber-500/20 border border-amber-400/40 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/30 whitespace-nowrap">
                404 Not Found
              </button>
              <button onClick={() => evaluateAction('403', true)} className="rounded-md bg-red-500/20 border border-red-400/40 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/30 whitespace-nowrap">
                403 Forbidden
              </button>
            </>
          )}
        </div>

        {/* Unique device special ability */}
        <button
          onClick={handleSpecialAbility}
          title={stage.deviceAbilityHint}
          className="rounded-md bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-300 whitespace-nowrap shrink-0"
        >
          Ability: {stage.deviceAbilityLabel}
        </button>
      </div>

      {feedback && (
        <p className={`text-xs ${feedback.ok ? 'text-emerald-300' : 'text-amber-300'}`}>
          {feedback.text}
        </p>
      )}
    </div>
  );
}

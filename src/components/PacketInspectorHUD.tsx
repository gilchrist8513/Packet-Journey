import { useMemo, useState } from 'react';
import { Eye, EyeOff, Lock, Pause, Play, X } from 'lucide-react';
import {
  HEADER_LAYERS,
  HeaderLayerId,
  NETWORK_STAGES,
} from '../data/networkStages';
import { ConnectionPhaseId, PHASE_MAP } from '../data/connectionPhases';

interface PacketInspectorHUDProps {
  isOpen: boolean;
  onClose: () => void;
  stageIndex: number;
  connectionPhase: ConnectionPhaseId;
  ttl: number;
  integrity: number;
  routeChoice: 'primary' | 'backup';
  timeFrozen: boolean;
  onToggleFreeze: () => void;
  layersActive: Record<HeaderLayerId, boolean>;
  onToggleLayer: (layer: HeaderLayerId) => void;
}

type InspectorTab = 'headers' | 'payload' | 'encapsulation';

interface HeaderFieldRow {
  field: string;
  value: string;
  note?: string;
}

interface LayerDetail {
  id: HeaderLayerId;
  title: string;
  bytes: number;
  rows: HeaderFieldRow[];
  hexSample: string;
  asciiSample: string;
}

function buildPacketBreakdown(
  stageIndex: number,
  ttl: number,
  routeChoice: 'primary' | 'backup',
  connectionPhase: ConnectionPhaseId
): LayerDetail[] {
  const phase = PHASE_MAP[connectionPhase];
  const isReturn = phase.direction === 'return';
  const afterNat = stageIndex >= 2;

  const clientIp = afterNat ? '203.0.113.17' : '192.168.1.42';
  const clientPort = afterNat ? '41008' : '54312';
  const serverIp = stageIndex === 3 && !isReturn ? '1.1.1.1' : '93.184.216.34';
  const serverPort = stageIndex === 3 && !isReturn ? '53 (UDP)' : '443 (TCP)';

  const srcIp = isReturn ? serverIp : clientIp;
  const dstIp = isReturn ? clientIp : serverIp;
  const srcPort = isReturn ? serverPort : clientPort;
  const dstPort = isReturn ? clientPort : serverPort;

  const srcIpNote = isReturn
    ? 'Origin server responding back'
    : afterNat
    ? 'Public NAT address (outbound)'
    : 'Private RFC 1918 LAN IP';

  const dstIpNote = isReturn
    ? stageIndex === 2
      ? 'Reverse NAT: 203.0.113.17 → 192.168.1.42'
      : afterNat
      ? 'Public NAT address (before rewrite)'
      : 'Restored private LAN IP'
    : stageIndex === 3
    ? 'Recursive DNS resolver'
    : 'atlas.example origin';

  const srcPortNote = isReturn
    ? 'Well-known HTTPS port'
    : stageIndex === 2
    ? 'NAT: 54312 → 41008'
    : afterNat
    ? 'NAT-mapped ephemeral port'
    : 'Client ephemeral port';

  const dstPortNote = isReturn
    ? stageIndex === 2
      ? 'Reverse NAT: 41008 → 54312'
      : afterNat
      ? 'Public NAT port (mapped)'
      : 'Original laptop socket'
    : stageIndex === 3
    ? 'DNS resolver port'
    : 'HTTPS service port';

  const macSrc = isReturn
    ? NETWORK_STAGES[Math.min(6, stageIndex + 1)].macLabel
    : NETWORK_STAGES[Math.max(0, stageIndex - 1)].macLabel;
  const macDst = NETWORK_STAGES[stageIndex].macLabel;

  const isDnsStage = stageIndex === 3 && !isReturn && phase.hasAppPayload;
  const isResponse = connectionPhase === 'http_200';
  const seqAckLabel = `SEQ ${phase.seq} · ACK ${phase.ack}`;
  const tlsBytes = phase.hasAppPayload ? 22 : 0;
  const httpBytes = phase.hasAppPayload ? (isResponse ? 186 : 148) : 0;

  return [
    {
      id: 'eth',
      title: 'Ethernet II Frame',
      bytes: 18,
      rows: [
        { field: 'Source MAC', value: macSrc, note: 'Rewritten on every L3 hop' },
        { field: 'Destination MAC', value: macDst, note: isReturn ? 'Previous hop toward client' : 'Next hop toward server' },
        { field: 'EtherType', value: '0x0800 (IPv4)' },
        { field: 'Frame Check (FCS)', value: isReturn ? '0x4E82C10B' : '0x9A4F2C18', note: 'CRC-32 integrity trailer' },
      ],
      hexSample: isReturn
        ? 'A4 5E 60 1C 8D 02 00 1A  2B FF 01 00 08 00 45 00'
        : '00 1A 2B FF 01 00 A4 5E  60 1C 8D 02 08 00 45 00',
      asciiSample: isReturn ? '.^`....+......E.' : '..+....^`.....E.',
    },
    {
      id: 'ip',
      title: 'IPv4 Packet Header',
      bytes: 20,
      rows: [
        { field: 'Source IP', value: srcIp, note: srcIpNote },
        { field: 'Destination IP', value: dstIp, note: dstIpNote },
        { field: 'Time To Live (TTL)', value: `${ttl} hops`, note: 'Decremented by each router' },
        { field: 'Protocol', value: isDnsStage ? '17 (UDP)' : '6 (TCP)' },
        { field: 'Route Path', value: routeChoice === 'primary' ? 'Primary Subsea (18ms)' : 'Backup Ring (42ms)' },
      ],
      hexSample: isReturn
        ? '45 00 00 28 91 04 40 00  3E 06 7A 4D 5D B8 D8 22'
        : '45 00 00 DC 4E 2A 40 00  3F 06 B2 1C CB 00 71 11',
      asciiSample: isReturn ? 'E..( ..@.>.zM].."' : 'E...N*@.?.....q.',
    },
    {
      id: 'tcp',
      title: isDnsStage ? 'UDP Datagram Header' : 'TCP Segment Header',
      bytes: isDnsStage ? 8 : 20,
      rows: [
        { field: 'Source Port', value: srcPort, note: srcPortNote },
        { field: 'Destination Port', value: dstPort, note: dstPortNote },
        { field: 'Seq / Ack', value: seqAckLabel, note: phase.hasAppPayload ? 'Tracks byte stream order' : '3-way handshake sync' },
        { field: 'Control Flags', value: phase.flags, note: phase.summary },
        { field: 'Checksum', value: isReturn ? '0x2D9F (Valid)' : '0x7C31 (Valid)' },
      ],
      hexSample:
        connectionPhase === 'syn'
          ? 'D4 28 01 BB 00 00 03 E8  00 00 00 00 50 02 FA F0'
          : connectionPhase === 'syn_ack'
          ? '01 BB D4 28 00 00 07 D0  00 00 03 E9 50 12 FA F0'
          : connectionPhase === 'ack'
          ? 'D4 28 01 BB 00 00 03 E9  00 00 07 D1 50 10 FA F0'
          : isReturn
          ? '01 BB A0 30 00 00 07 D1  00 00 04 7D 50 18 FA F0'
          : 'A0 30 01 BB 00 00 03 E9  00 00 07 D1 50 18 FA F0',
      asciiSample: phase.hasAppPayload ? '.0..........P...' : '.(..........P...',
    },
    {
      id: 'tls',
      title: 'TLS 1.3 Record Layer',
      bytes: tlsBytes,
      rows: phase.hasAppPayload
        ? [
            { field: 'Content Type', value: 'Application Data (0x17)' },
            { field: 'Version', value: 'TLS 1.3 (0x0303)' },
            { field: 'Cipher Suite', value: 'TLS_AES_256_GCM_SHA384' },
            { field: 'Auth Tag', value: '128-bit AEAD Verified', note: 'Protects against tampering' },
          ]
        : [
            { field: 'Layer Status', value: 'Not attached during TCP handshake', note: 'TCP establishes ordering before TLS starts' },
            { field: 'Phase', value: phase.label, note: phase.bytesNote },
          ],
      hexSample: phase.hasAppPayload
        ? '17 03 03 00 A6 9D 41 F2  0C 7B 88 E3 52 1A 9B 44'
        : '00 00 00 00 00 00 00 00  00 00 00 00 00 00 00 00',
      asciiSample: phase.hasAppPayload ? '......A..{..R..D' : '(no TLS record) ',
    },
    {
      id: 'http',
      title: 'HTTP Application Payload',
      bytes: httpBytes,
      rows: phase.hasAppPayload
        ? isResponse
          ? [
              { field: 'Status Line', value: 'HTTP/2 200 OK' },
              { field: 'Content-Type', value: 'text/html; charset=utf-8' },
              { field: 'Strict-Transport', value: 'max-age=31536000' },
              { field: 'Payload Size', value: '186 bytes (HTML body)' },
            ]
          : [
              { field: 'Method / Path', value: 'GET /index.html HTTP/1.1' },
              { field: 'Host', value: 'atlas.example' },
              { field: 'Accept', value: 'text/html,application/xhtml+xml' },
              { field: 'User-Agent', value: 'PacketOdyssey/1.0' },
            ]
        : [
            { field: 'Layer Status', value: 'Not attached during TCP handshake', note: '0 bytes application data carried in this segment' },
            { field: 'Next Step', value: 'Open HTTP GET after ACK completes' },
          ],
      hexSample: !phase.hasAppPayload
        ? '00 00 00 00 00 00 00 00  00 00 00 00 00 00 00 00'
        : isResponse
        ? '48 54 54 50 2F 32 20 32  30 30 20 4F 4B 0D 0A 63'
        : '47 45 54 20 2F 69 6E 64  65 78 2E 68 74 6D 6C 20',
      asciiSample: !phase.hasAppPayload
        ? '(empty payload) '
        : isResponse
        ? 'HTTP/2 200 OK..c'
        : 'GET /index.html ',
    },
  ];
}

export function PacketInspectorHUD({
  isOpen,
  onClose,
  stageIndex,
  connectionPhase,
  ttl,
  integrity,
  routeChoice,
  timeFrozen,
  onToggleFreeze,
  layersActive,
  onToggleLayer,
}: PacketInspectorHUDProps) {
  const [tab, setTab] = useState<InspectorTab>('headers');
  const [selectedLayer, setSelectedLayer] = useState<HeaderLayerId>('ip');
  const [showDecrypted, setShowDecrypted] = useState(true);

  const stage = NETWORK_STAGES[stageIndex];
  const phase = PHASE_MAP[connectionPhase];
  const isReturn = phase.direction === 'return';
  const layers = useMemo(
    () => buildPacketBreakdown(stageIndex, ttl, routeChoice, connectionPhase),
    [stageIndex, ttl, routeChoice, connectionPhase]
  );

  if (!isOpen) return null;

  const totalBytes = layers.reduce((sum, l) => sum + (layersActive[l.id] ? l.bytes : 0), 0);
  const activeDetail = layers.find((l) => l.id === selectedLayer) || layers[1];

  return (
    <section
      aria-label="Interactive packet inspector"
      className="panel-surface fixed top-16 left-4 bottom-28 z-30 flex w-[min(410px,94vw)] flex-col rounded-xl shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-700/40 px-4 pt-3.5 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className={timeFrozen ? 'text-amber-300 font-medium' : 'text-sky-300'}>
              {timeFrozen ? 'Paused' : 'Live'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">Node {stage.index}: {stage.shortName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{totalBytes} B</span>
          </div>
          <h2
            className="mt-0.5 text-lg font-semibold text-slate-100"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Packet Inspector
          </h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-mono font-semibold" style={{ color: phase.accentHex }}>
              {phase.label}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-slate-400">{phase.directionLabel}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="font-mono text-slate-400">
              SEQ {phase.seq} / ACK {phase.ack}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onToggleFreeze}
            className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              timeFrozen
                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
            }`}
          >
            {timeFrozen ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span>{timeFrozen ? 'Resume' : 'Freeze'}</span>
          </button>
          <button
            onClick={onClose}
            aria-label="Close packet inspector"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-700/35 px-4 py-2">
        {(['headers', 'payload', 'encapsulation'] as InspectorTab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
              tab === t
                ? 'bg-slate-100 text-slate-950'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
            }`}
          >
            {t}
          </button>
        ))}
        <div className="ml-auto font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
          TTL {ttl} · {integrity}%
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="hud-scroll flex-1 space-y-4 overflow-y-auto px-4 py-3.5 text-xs">
        {tab === 'headers' && (
          <>
            {/* Clickable horizontal layer selector bar */}
            <div className="flex flex-wrap gap-1.5">
              {layers.map((l) => {
                const meta = HEADER_LAYERS[l.id];
                const isSelected = selectedLayer === l.id;
                return (
                  <button
                    key={l.id}
                    onClick={() => setSelectedLayer(l.id)}
                    className="rounded-md px-2.5 py-1.5 font-mono text-[11px] font-medium transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: isSelected
                        ? 'rgba(30, 41, 59, 0.98)'
                        : 'rgba(15, 23, 42, 0.6)',
                      border: isSelected
                        ? `1px solid ${meta.color}`
                        : '1px solid rgba(148, 163, 184, 0.16)',
                      color: isSelected ? meta.color : '#94a3b8',
                    }}
                  >
                    {meta.label} · {l.bytes}B
                  </button>
                );
              })}
            </div>

            {/* Selected Layer Header Fields */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">{activeDetail.title}</h3>
                <span className="font-mono text-[11px] text-slate-400">
                  {HEADER_LAYERS[activeDetail.id].osi}
                </span>
              </div>
              <div className="divide-y divide-slate-700/35 rounded-lg border border-slate-700/40 bg-[#0a101b]">
                {activeDetail.rows.map((r) => (
                  <div key={r.field} className="px-3 py-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-slate-400">{r.field}</span>
                      <span className="font-mono text-slate-100 tabular-nums text-right">
                        {r.value}
                      </span>
                    </div>
                    {r.note && (
                      <p className="mt-0.5 text-[11px] text-slate-500">{r.note}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Compact Hex preview for active layer */}
            <div>
              <div className="mb-1.5 text-[11px] font-medium text-slate-400">
                Wire bytes (first 16 octets)
              </div>
              <div className="rounded-lg bg-[#090e18] p-2.5 font-mono text-[11px] leading-relaxed">
                <div className="text-sky-300 tabular-nums">{activeDetail.hexSample}</div>
                <div className="mt-1 text-slate-500">ASCII: {activeDetail.asciiSample}</div>
              </div>
            </div>
          </>
        )}

        {tab === 'payload' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-slate-200 font-medium">
                <Lock className="h-3.5 w-3.5 text-indigo-300" />
                <span>
                  {!phase.hasAppPayload
                    ? 'No Application Payload'
                    : showDecrypted
                    ? 'Decrypted Application Data'
                    : 'Encrypted Ciphertext on Wire'}
                </span>
              </div>
              {phase.hasAppPayload && (
                <button
                  onClick={() => setShowDecrypted((v) => !v)}
                  className="flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
                >
                  {showDecrypted ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  <span>{showDecrypted ? 'View Wire' : 'Decrypt'}</span>
                </button>
              )}
            </div>

            {!phase.hasAppPayload ? (
              <div className="rounded-lg border border-slate-700/45 bg-[#090e18] p-3 text-xs leading-relaxed text-slate-300">
                <div className="font-mono font-semibold" style={{ color: phase.accentHex }}>
                  0 bytes application data — {phase.label}
                </div>
                <p className="mt-1.5 text-slate-400">
                  {phase.summary} Establishing TCP sequence numbers first prevents dropped or out-of-order HTTP traffic.
                </p>
                <div className="mt-2.5 font-mono text-[11px] text-slate-500">
                  Flags: <span className="text-slate-200">{phase.flags}</span> · SEQ{' '}
                  <span className="text-slate-200">{phase.seq}</span> · ACK{' '}
                  <span className="text-slate-200">{phase.ack}</span>
                </div>
              </div>
            ) : showDecrypted ? (
              <pre className="rounded-lg border border-slate-700/40 bg-[#090e18] p-3 font-mono text-[11px] leading-relaxed text-emerald-200 whitespace-pre-wrap">
                {connectionPhase === 'http_200'
                  ? `HTTP/2 200 OK\ncontent-type: text/html; charset=utf-8\nstrict-transport-security: max-age=31536000\n\n<!doctype html>\n<title>Atlas Example</title>\n<h1>Delivered cleanly over 6 hops.</h1>`
                  : stageIndex === 3
                  ? `DNS Query (UDP/53 · Recursive Desired)\nQuestion: atlas.example. IN A\nAnswer:   93.184.216.34 (TTL 300s)`
                  : `GET /index.html HTTP/1.1\nHost: atlas.example\nAccept: text/html\nAccept-Encoding: gzip, br\nConnection: keep-alive`}
              </pre>
            ) : (
              <div className="rounded-lg border border-indigo-400/30 bg-[#090e18] p-3 font-mono text-[11px] leading-relaxed text-indigo-200">
                <div>0000  17 03 03 00 A6 9D 41 F2 0C 7B 88 E3 52 1A 9B 44</div>
                <div>0010  E4 72 09 6F BC 31 5A 88 2F D1 A0 6C 93 48 11 7E</div>
                <div>0020  4A 8D 23 C5 77 1B 62 09 F8 E2 5D 34 A1 66 0B 9C</div>
                <div>0030  70 D4 18 5E 2B 93 C7 40 16 8A F1 3E 55 B0 29 6D</div>
                <p className="mt-2 font-sans text-[11px] text-slate-400">
                  Without the TLS 1.3 session key, switches, routers, and ISPs see only opaque AEAD-protected ciphertext.
                </p>
              </div>
            )}

            <div className="border-t border-slate-700/35 pt-3">
              <div className="mb-1.5 text-[11px] font-medium text-slate-400">Full frame byte distribution</div>
              <div className="flex h-3 w-full overflow-hidden rounded">
                {layers.map((l) => (
                  <div
                    key={l.id}
                    title={`${HEADER_LAYERS[l.id].label}: ${l.bytes} bytes`}
                    style={{
                      width: `${(l.bytes / Math.max(1, totalBytes)) * 100}%`,
                      backgroundColor: layersActive[l.id] ? HEADER_LAYERS[l.id].color : '#1e293b',
                      opacity: layersActive[l.id] ? 0.9 : 0.3,
                    }}
                  />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-slate-400 tabular-nums">
                {layers.map((l) => (
                  <span key={l.id}>
                    <span style={{ color: HEADER_LAYERS[l.id].color }}>{HEADER_LAYERS[l.id].label}</span> {l.bytes}B
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'encapsulation' && (
          <div className="space-y-3">
            <p className="text-slate-300 leading-relaxed">
              Toggle any layer below to peel or wrap the matching 3D ring on the live packet right in the scene.
            </p>
            <div className="space-y-2">
              {layers.map((l, idx) => {
                const meta = HEADER_LAYERS[l.id];
                const wrapped = layersActive[l.id];
                const isStageFocus = stage.packetRequiredHeader === l.id;
                return (
                  <button
                    key={l.id}
                    onClick={() => onToggleLayer(l.id)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-slate-800/80"
                    style={{
                      backgroundColor: wrapped ? 'rgba(30, 41, 59, 0.85)' : 'rgba(15, 23, 42, 0.45)',
                      border: isStageFocus
                        ? `1px solid ${meta.color}`
                        : '1px solid rgba(148, 163, 184, 0.16)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-slate-500">
                          {idx + 1}
                        </span>
                        <span className="font-mono font-semibold" style={{ color: meta.color }}>
                          {meta.label}
                        </span>
                        <span className="text-slate-400">{meta.osi}</span>
                        {isStageFocus && (
                          <span className="text-[11px] text-amber-300">Active here</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">{meta.shortRole}</p>
                    </div>
                    <span className={`shrink-0 font-mono text-[11px] ${wrapped ? 'text-emerald-300' : 'text-slate-500'}`}>
                      {wrapped ? 'Wrapped' : 'Stripped'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Footer summary */}
      <div className="flex items-center justify-between border-t border-slate-700/40 px-4 py-2 text-[11px] text-slate-400">
        <span>Click the 3D packet anytime to inspect</span>
        <span className="font-mono tabular-nums" style={{ color: phase.accentHex }}>
          {isReturn ? 'Return trip' : 'Outbound trip'} · {phase.shortLabel}
        </span>
      </div>
    </section>
  );
}

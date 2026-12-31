import { HeaderLayerId, RoleId } from './networkStages';

export type ConnectionPhaseId = 'syn' | 'syn_ack' | 'ack' | 'http_get' | 'http_200';

export type PhaseDirection = 'outbound' | 'return';

export interface ConnectionPhaseSpec {
  id: ConnectionPhaseId;
  index: number;
  label: string;
  shortLabel: string;
  direction: PhaseDirection;
  directionLabel: string;
  seq: number;
  ack: number;
  flags: string;
  accentHex: string;
  visibleLayers: Record<HeaderLayerId, boolean>;
  hasAppPayload: boolean;
  summary: string;
  bytesNote: string;
}

export const CONNECTION_PHASES: ConnectionPhaseSpec[] = [
  {
    id: 'syn',
    index: 0,
    label: 'TCP SYN',
    shortLabel: 'SYN',
    direction: 'outbound',
    directionLabel: 'Client → Server',
    seq: 1000,
    ack: 0,
    flags: 'SYN',
    accentHex: '#38bdf8',
    visibleLayers: { eth: true, ip: true, tcp: true, tls: false, http: false },
    hasAppPayload: false,
    summary: 'Client initiates a reliable TCP session and proposes starting sequence number 1000.',
    bytesNote: 'No TLS or HTTP payload yet — transport headers only.',
  },
  {
    id: 'syn_ack',
    index: 1,
    label: 'TCP SYN-ACK',
    shortLabel: 'SYN-ACK',
    direction: 'return',
    directionLabel: 'Server → Client',
    seq: 2000,
    ack: 1001,
    flags: 'SYN, ACK',
    accentHex: '#f59e0b',
    visibleLayers: { eth: true, ip: true, tcp: true, tls: false, http: false },
    hasAppPayload: false,
    summary: 'Server acknowledges SEQ 1000 (expects 1001 next) and proposes its own SEQ 2000.',
    bytesNote: 'Uses the Gateway NAT table to translate the public port back to the laptop.',
  },
  {
    id: 'ack',
    index: 2,
    label: 'TCP ACK',
    shortLabel: 'ACK',
    direction: 'outbound',
    directionLabel: 'Client → Server',
    seq: 1001,
    ack: 2001,
    flags: 'ACK',
    accentHex: '#10b981',
    visibleLayers: { eth: true, ip: true, tcp: true, tls: false, http: false },
    hasAppPayload: false,
    summary: 'Client confirms receipt of SEQ 2000. The 3-way handshake is complete and the session is open.',
    bytesNote: 'Connection state moves to ESTABLISHED on both endpoints.',
  },
  {
    id: 'http_get',
    index: 3,
    label: 'HTTP GET',
    shortLabel: 'GET',
    direction: 'outbound',
    directionLabel: 'Client → Server',
    seq: 1001,
    ack: 2001,
    flags: 'PSH, ACK',
    accentHex: '#818cf8',
    visibleLayers: { eth: true, ip: true, tcp: true, tls: true, http: true },
    hasAppPayload: true,
    summary: 'Client sends GET /index.html encrypted inside TLS 1.3 over the established TCP stream.',
    bytesNote: 'Full 5-layer encapsulation: ETH → IP → TCP → TLS → HTTP.',
  },
  {
    id: 'http_200',
    index: 4,
    label: 'HTTP 200 OK',
    shortLabel: '200 OK',
    direction: 'return',
    directionLabel: 'Server → Client',
    seq: 2001,
    ack: 1149,
    flags: 'PSH, ACK',
    accentHex: '#10b981',
    visibleLayers: { eth: true, ip: true, tcp: true, tls: true, http: true },
    hasAppPayload: true,
    summary: 'Origin server returns the encrypted HTML response back to the client laptop via reverse NAT.',
    bytesNote: 'Completes the full round-trip conversation.',
  },
];

export const PHASE_MAP: Record<ConnectionPhaseId, ConnectionPhaseSpec> = CONNECTION_PHASES.reduce(
  (acc, spec) => {
    acc[spec.id] = spec;
    return acc;
  },
  {} as Record<ConnectionPhaseId, ConnectionPhaseSpec>
);

export function getNextPhase(current: ConnectionPhaseId): ConnectionPhaseId | null {
  const idx = CONNECTION_PHASES.findIndex((p) => p.id === current);
  if (idx < 0 || idx >= CONNECTION_PHASES.length - 1) return null;
  return CONNECTION_PHASES[idx + 1].id;
}

export type MissionEventId =
  | 'phase_syn_done'
  | 'phase_syn_ack_done'
  | 'phase_ack_inspected'
  | 'packet_tls_shield'
  | 'packet_shard_or_ping'
  | 'nat_inspected'
  | 'switch_handled'
  | 'firewall_blocked'
  | 'primary_link_cut'
  | 'https_burst_spawned'
  | 'phase_200_done'
  | 'return_inspected'
  | 'server_quiz_mastered';

export interface MissionStep {
  id: MissionEventId;
  label: string;
  hint: string;
  jumpRole: RoleId;
  jumpStage: number;
  jumpPhase?: ConnectionPhaseId;
  openInspector?: boolean;
}

export interface GuidedMission {
  id: string;
  number: number;
  title: string;
  summary: string;
  steps: MissionStep[];
}

export const GUIDED_MISSIONS: GuidedMission[] = [
  {
    id: 'm1-handshake',
    number: 1,
    title: 'Shake Hands First',
    summary: 'Watch the TCP 3-way handshake open a reliable session before any web data moves.',
    steps: [
      {
        id: 'phase_syn_done',
        label: 'Complete an outbound TCP SYN trip',
        hint: 'Switch to Packet mode and let SYN travel from Client to Server.',
        jumpRole: 'packet',
        jumpStage: 0,
        jumpPhase: 'syn',
      },
      {
        id: 'phase_syn_ack_done',
        label: 'Watch SYN-ACK return to the laptop',
        hint: 'Let the Server reply travel backward along the conduits.',
        jumpRole: 'packet',
        jumpStage: 6,
        jumpPhase: 'syn_ack',
      },
      {
        id: 'phase_ack_inspected',
        label: 'Inspect the ACK header flags',
        hint: 'Jump to ACK and open the Packet Inspector (or click the 3D packet).',
        jumpRole: 'packet',
        jumpStage: 0,
        jumpPhase: 'ack',
        openInspector: true,
      },
    ],
  },
  {
    id: 'm2-encapsulation',
    number: 2,
    title: 'Seal & Cross the LAN',
    summary: 'Ride the encrypted HTTP GET request, protect it in transit, and verify NAT rewriting.',
    steps: [
      {
        id: 'packet_tls_shield',
        label: 'Toggle the TLS/protocol shield during GET',
        hint: 'In Packet mode, press the shield action or E during HTTP GET.',
        jumpRole: 'packet',
        jumpStage: 0,
        jumpPhase: 'http_get',
      },
      {
        id: 'packet_shard_or_ping',
        label: 'Collect a shard or fire an ICMP Ping',
        hint: 'Steer into a green checksum shard or press P to send an ICMP Ping.',
        jumpRole: 'packet',
        jumpStage: 1,
        jumpPhase: 'http_get',
      },
      {
        id: 'nat_inspected',
        label: 'Inspect NAT translation at the Router',
        hint: 'Pause at Stage 2 (NAT Router) with the Packet Inspector open.',
        jumpRole: 'topdown',
        jumpStage: 2,
        jumpPhase: 'http_get',
        openInspector: true,
      },
    ],
  },
  {
    id: 'm3-perimeter',
    number: 3,
    title: 'Guard the Perimeter',
    summary: 'Operate real networking hardware to switch frames cleanly and block rogue traffic.',
    steps: [
      {
        id: 'switch_handled',
        label: 'Forward a frame at the L2 Switch',
        hint: 'Switch to Device mode on Stage 1 and route an arriving frame.',
        jumpRole: 'device',
        jumpStage: 1,
      },
      {
        id: 'firewall_blocked',
        label: 'Drop a rogue probe at the Firewall',
        hint: 'Open Stage 4 (Firewall) in Device mode and block a Telnet or spoofed probe.',
        jumpRole: 'device',
        jumpStage: 4,
      },
    ],
  },
  {
    id: 'm4-failover',
    number: 4,
    title: 'Survive a Fiber Cut',
    summary: 'Test network resilience by severing the primary backbone link and observing failover.',
    steps: [
      {
        id: 'primary_link_cut',
        label: 'Cut the Primary Subsea Fiber link',
        hint: 'In Top-Down view, click Cut Primary Fiber (or click the link in 3D).',
        jumpRole: 'topdown',
        jumpStage: 5,
      },
      {
        id: 'https_burst_spawned',
        label: 'Inject an HTTPS burst onto the backup ring',
        hint: 'Spawn an HTTPS Burst to watch traffic reroute automatically.',
        jumpRole: 'topdown',
        jumpStage: 5,
      },
    ],
  },
  {
    id: 'm5-roundtrip',
    number: 5,
    title: 'Bring Home 200 OK',
    summary: 'Follow the server response back home and verify reversed headers and decapsulation.',
    steps: [
      {
        id: 'phase_200_done',
        label: 'Deliver HTTP 200 OK back to the laptop',
        hint: 'Ride or play Phase 5 (200 OK) until it lands at Stage 0.',
        jumpRole: 'packet',
        jumpStage: 6,
        jumpPhase: 'http_200',
      },
      {
        id: 'return_inspected',
        label: 'Inspect the return packet headers',
        hint: 'Open Packet Inspector during 200 OK to see reversed IPs & ports.',
        jumpRole: 'topdown',
        jumpStage: 2,
        jumpPhase: 'http_200',
        openInspector: true,
      },
      {
        id: 'server_quiz_mastered',
        label: 'Pass the Origin Server quick check',
        hint: 'Open the Stage Guide on Stage 6 and answer the quick check question.',
        jumpRole: 'topdown',
        jumpStage: 6,
      },
    ],
  },
];

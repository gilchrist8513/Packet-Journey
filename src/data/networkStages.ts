export type RoleId = 'packet' | 'device' | 'topdown' | 'firstperson';

export type LayerFilter = 'all' | 'l2' | 'l3' | 'l7';

export type HeaderLayerId = 'eth' | 'ip' | 'tcp' | 'tls' | 'http';

export interface HeaderLayerSpec {
  id: HeaderLayerId;
  label: string;
  osi: string;
  shortRole: string;
  color: string;
  sampleField: string;
}

export interface NetworkStage {
  index: number;
  id: string;
  name: string;
  shortName: string;
  subtitle: string;
  ipLabel: string;
  macLabel: string;
  osiLayer: string;
  tcpipLayer: string;
  layerCategory: 'l2' | 'l3' | 'l7';
  position: [number, number, number];
  accentHex: string;
  summary: string;
  analogy: string;
  keySteps: string[];
  activeHeaders: HeaderLayerId[];
  addedHeader?: HeaderLayerId;
  removedHeader?: HeaderLayerId;
  packetActionLabel: string;
  packetRequiredHeader: HeaderLayerId;
  packetHint: string;
  cliCommand: string;
  cliOutput: string;
  deviceRoleTitle: string;
  deviceObjective: string;
  deviceAbilityLabel: string;
  deviceAbilityHint: string;
  quiz: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  };
}

export interface DeviceTrafficItem {
  id: string;
  stageIndex: number;
  label: string;
  protocol: string;
  srcIp: string;
  dstIp: string;
  srcPort: number;
  dstPort: number;
  macDst: string;
  ttl: number;
  flags: string;
  domain?: string;
  path?: string;
  cached?: boolean;
  isMalicious: boolean;
  detail: string;
  expectedAction: string;
  reason: string;
}

export interface LinkDef {
  id: string;
  fromStage: number;
  toStage: number;
  isAlternate?: boolean;
  label: string;
  medium: string;
  latencyMs: number;
  bandwidthGbps: number;
  layerCategory: 'l2' | 'l3' | 'l7';
}

export const HEADER_LAYERS: Record<HeaderLayerId, HeaderLayerSpec> = {
  http: {
    id: 'http',
    label: 'HTTP',
    osi: 'L7',
    shortRole: 'Application request',
    color: '#38bdf8',
    sampleField: 'GET /index.html HTTP/1.1',
  },
  tls: {
    id: 'tls',
    label: 'TLS',
    osi: 'L6',
    shortRole: 'Encryption envelope',
    color: '#818cf8',
    sampleField: 'TLS 1.3 · AES-256-GCM',
  },
  tcp: {
    id: 'tcp',
    label: 'TCP',
    osi: 'L4',
    shortRole: 'Ports & reliability',
    color: '#34d399',
    sampleField: '54312 → 443 · SEQ 1042',
  },
  ip: {
    id: 'ip',
    label: 'IP',
    osi: 'L3',
    shortRole: 'Global addressing & TTL',
    color: '#f59e0b',
    sampleField: '192.168.1.42 → 93.184.216.34 · TTL 64',
  },
  eth: {
    id: 'eth',
    label: 'ETH',
    osi: 'L2',
    shortRole: 'Hop-to-hop MAC frame',
    color: '#94a3b8',
    sampleField: 'MAC A4:5E:60 → 00:1A:2B · CRC32',
  },
};

export const NETWORK_STAGES: NetworkStage[] = [
  {
    index: 0,
    id: 'client',
    name: 'Client Laptop',
    shortName: 'Client',
    subtitle: 'Origin endpoint & encapsulation',
    ipLabel: '192.168.1.42',
    macLabel: 'A4:5E:60:1C:8D:02',
    osiLayer: 'Layers 7–1',
    tcpipLayer: 'Application → Link',
    layerCategory: 'l7',
    position: [-30, 0, 5.5],
    accentHex: '#38bdf8',
    summary:
      'Your browser builds an HTTP request, encrypts it with TLS, splits it into TCP segments, stamps source and destination IP addresses, and wraps the frame in an Ethernet header for the first hop.',
    analogy:
      'Like sealing a letter inside a security envelope, slipping that into a tracked courier box, writing the city street address, and handing it to the local mailroom.',
    keySteps: [
      'Application creates GET /index.html for atlas.example.',
      'TLS 1.3 encrypts the payload so eavesdroppers cannot read it.',
      'TCP assigns ephemeral port 54312 and target port 443.',
      'IP adds logical addresses and sets TTL to 64 hops.',
      'Ethernet frames the bits with the next-hop gateway MAC address.',
    ],
    activeHeaders: ['http', 'tls', 'tcp', 'ip', 'eth'],
    addedHeader: 'http',
    packetActionLabel: 'Wrap TLS & TCP',
    packetRequiredHeader: 'tls',
    packetHint: 'Engage your TLS shield before entering the wire so the payload stays confidential.',
    cliCommand: 'curl -sv https://atlas.example/index.html',
    cliOutput: '> GET /index.html HTTP/1.1\n> Host: atlas.example\n* TLSv1.3 (IN), handshake finished',
    deviceRoleTitle: 'Endpoint Dispatcher',
    deviceObjective: 'Select the required encapsulation headers before transmitting the outgoing frame.',
    deviceAbilityLabel: 'Auto-Stack',
    deviceAbilityHint: 'Verify and latch the full OSI stack for rapid dispatch.',
    quiz: {
      question: 'Which layer guarantees reliable, ordered delivery using sequence numbers and port numbers?',
      options: ['Ethernet (Layer 2)', 'IP (Layer 3)', 'TCP (Layer 4)', 'DNS (Layer 7)'],
      correctIndex: 2,
      explanation: 'TCP (Transport Layer 4) handles ports (like 443), sequence numbers, acknowledgments, and retransmissions.',
    },
  },
  {
    index: 1,
    id: 'switch',
    name: 'Local L2 Switch',
    shortName: 'Switch',
    subtitle: 'MAC learning & frame forwarding',
    ipLabel: 'VLAN 10 · Mgmt',
    macLabel: '00:1A:2B:3C:4D:01',
    osiLayer: 'Layer 2',
    tcpipLayer: 'Link Layer',
    layerCategory: 'l2',
    position: [-20, 0, -2.5],
    accentHex: '#94a3b8',
    summary:
      'The switch never opens the IP packet or HTTP message. It reads only the Ethernet MAC addresses, learns which port owns the sender MAC in its CAM table, and sends the frame out the exact uplink port.',
    analogy:
      'Like an office mailroom clerk who checks only the room badge on a tote bag and drops it straight into the right hallway chute without opening the box.',
    keySteps: [
      'Reads the Source MAC to record which physical port connects the laptop.',
      'Looks up the Destination MAC inside its hardware CAM table.',
      'Forwards cleanly out Port 1 (Router Uplink) if known.',
      'Floods all other ports only if the Destination MAC is unknown.',
    ],
    activeHeaders: ['http', 'tls', 'tcp', 'ip', 'eth'],
    packetActionLabel: 'Verify MAC',
    packetRequiredHeader: 'eth',
    packetHint: 'Keep your Ethernet frame header intact so the switch can read your destination MAC.',
    cliCommand: 'show mac address-table vlan 10',
    cliOutput: 'VLAN  MAC Address        Port\n  10  A4:5E:60:1C:8D:02  Gi0/4\n  10  00:1A:2B:FF:01:00  Gi0/1',
    deviceRoleTitle: 'L2 Switch Console',
    deviceObjective: 'Forward arriving Ethernet frames to the matching port using the CAM table.',
    deviceAbilityLabel: 'Learn CAM',
    deviceAbilityHint: 'Instantly cache unknown MAC addresses to stop broadcast flooding.',
    quiz: {
      question: 'What does an Ethernet switch do when a frame arrives with an unknown destination MAC address?',
      options: [
        'Deletes the frame immediately',
        'Floods it out all ports except the one it arrived on',
        'Asks a public DNS server for the MAC address',
        'Encrypts the frame with TLS',
      ],
      correctIndex: 1,
      explanation: 'Unknown unicast flooding broadcasts the frame out every other port in the VLAN so the real owner can reply and be learned.',
    },
  },
  {
    index: 2,
    id: 'router',
    name: 'Home Gateway Router',
    shortName: 'NAT Router',
    subtitle: 'Default gateway, NAT & TTL decrement',
    ipLabel: '192.168.1.1 ↔ 203.0.113.17',
    macLabel: '00:1A:2B:FF:01:00',
    osiLayer: 'Layer 3',
    tcpipLayer: 'Internet Layer',
    layerCategory: 'l3',
    position: [-10, 0, 4.5],
    accentHex: '#f59e0b',
    summary:
      'Crossing from your home LAN onto the public internet requires Network Address Translation (NAT). The router strips the local Ethernet header, rewrites your private IP to a public IP:port pair, lowers TTL by 1, and adds a fresh WAN header.',
    analogy:
      'Like a building concierge who replaces your internal desk extension with the company’s main phone number and logs which desk should receive the callback.',
    keySteps: [
      'Strips the incoming LAN Ethernet frame header.',
      'Replaces private 192.168.1.42:54312 with public 203.0.113.17:41008.',
      'Records the mapping in the NAT state table for the return reply.',
      'Decrements TTL (64 → 63) so lost packets cannot loop forever.',
    ],
    activeHeaders: ['http', 'tls', 'tcp', 'ip', 'eth'],
    packetActionLabel: 'Stamp IP & TTL',
    packetRequiredHeader: 'ip',
    packetHint: 'Prepare your IP header for NAT rewriting and a TTL decrement from 64 to 63.',
    cliCommand: 'ip nat show translations',
    cliOutput: 'inside 192.168.1.42:54312 -> outside 203.0.113.17:41008 [TCP]',
    deviceRoleTitle: 'Gateway NAT Operator',
    deviceObjective: 'Translate valid private LAN packets to public ports and drop expired TTL=0 packets.',
    deviceAbilityLabel: 'Renew NAT Pool',
    deviceAbilityHint: 'Clear stale entries and expand ephemeral public ports for faster forwarding.',
    quiz: {
      question: 'Why does every Layer-3 router subtract 1 from the IP packet’s TTL (Time To Live) field?',
      options: [
        'To shrink packet file size',
        'To prevent packets from looping endlessly across misconfigured networks',
        'To speed up Wi-Fi encryption',
        'To compress the HTTP header',
      ],
      correctIndex: 1,
      explanation: 'If TTL reaches 0, the router discards the packet and sends an ICMP Time Exceeded message — which is also how traceroute works.',
    },
  },
  {
    index: 3,
    id: 'dns',
    name: 'DNS Resolver',
    shortName: 'DNS',
    subtitle: 'Hostname-to-IP directory lookup',
    ipLabel: '1.1.1.1 · UDP 53',
    macLabel: '02:42:AC:11:00:53',
    osiLayer: 'Layer 7',
    tcpipLayer: 'Application Layer',
    layerCategory: 'l7',
    position: [0, 0, -4.5],
    accentHex: '#38bdf8',
    summary:
      'Machines route by IP address, not domain names. Before sending HTTPS traffic, your resolver translates atlas.example into 93.184.216.34 — returning instantly on a cache hit, or walking Root → TLD → Authoritative servers on a miss.',
    analogy:
      'Like checking a saved contact card on your phone first; if it is not saved, you call directory assistance to find the exact street number.',
    keySteps: [
      'Checks local TTL-bounded RAM cache for atlas.example.',
      'On a cache miss, queries a Root server for the .example TLD.',
      'Follows the referral to the authoritative nameserver.',
      'Returns the A record (93.184.216.34) and caches it for later.',
    ],
    activeHeaders: ['http', 'tls', 'tcp', 'ip', 'eth'],
    packetActionLabel: 'Resolve Host',
    packetRequiredHeader: 'http',
    packetHint: 'Confirm the destination hostname so the resolver can bind the exact IP address.',
    cliCommand: 'dig +short atlas.example A',
    cliOutput: '93.184.216.34  (TTL 300s · NOERROR · UDP/53)',
    deviceRoleTitle: 'DNS Resolver Desk',
    deviceObjective: 'Serve cached records immediately or launch a recursive lookup for uncached domains.',
    deviceAbilityLabel: 'Warm Cache',
    deviceAbilityHint: 'Prefetch popular TLD referrals to turn the next miss into a cache hit.',
    quiz: {
      question: 'What happens when a recursive DNS resolver gets a cache miss?',
      options: [
        'It gives up and returns HTTP 404',
        'It walks Root, TLD, and Authoritative servers to find the IP',
        'It sends the request straight to the local switch',
        'It lowers the TCP port number',
      ],
      correctIndex: 1,
      explanation: 'A recursive resolver queries the hierarchy (Root → TLD → Authoritative), then caches the answer up to its DNS TTL.',
    },
  },
  {
    index: 4,
    id: 'firewall',
    name: 'Perimeter Firewall',
    shortName: 'Firewall',
    subtitle: 'Stateful inspection & ACL gatekeeping',
    ipLabel: 'Edge ACL · Policy 100',
    macLabel: '00:1B:44:11:3A:B7',
    osiLayer: 'Layers 3–4',
    tcpipLayer: 'Internet / Transport',
    layerCategory: 'l3',
    position: [10, 0, 4.0],
    accentHex: '#ef4444',
    summary:
      'Every crossing packet faces a stateful inspection checkpoint. The firewall checks the 5-tuple (source IP, destination IP, source port, destination port, and protocol) plus active connection state to pass valid HTTPS and block probes.',
    analogy:
      'Like airport security checking boarding passes against the flight manifest — legitimate ticketed travelers glide through, while forged passes are stopped.',
    keySteps: [
      'Reads IP addresses, TCP/UDP ports, and connection flags.',
      'Allows established return traffic and permitted outbound port 443.',
      'Drops unencrypted Telnet (port 23), spoofed LAN sources, and floods.',
      'Logs rule hits without decrypting the private TLS payload.',
    ],
    activeHeaders: ['http', 'tls', 'tcp', 'ip', 'eth'],
    packetActionLabel: 'Pass Port 443',
    packetRequiredHeader: 'tcp',
    packetHint: 'Verify your TCP destination port 443 and clean flags to clear stateful inspection.',
    cliCommand: 'nft list table inet filter',
    cliOutput: 'tcp dport 443 ct state new,established accept\ntcp dport 23 drop comment "legacy telnet"',
    deviceRoleTitle: 'Firewall Gatekeeper',
    deviceObjective: 'Inspect each 5-tuple and allow clean HTTPS/DNS traffic while dropping rogue probes.',
    deviceAbilityLabel: 'Lockdown Pulse',
    deviceAbilityHint: 'Purge an active wave of rogue packets simultaneously with an edge sweep.',
    quiz: {
      question: 'Which five fields form the classic "5-tuple" inspected by a stateful firewall?',
      options: [
        'HTML, CSS, JS, JSON, and XML',
        'Src IP, Dst IP, Src Port, Dst Port, and Protocol',
        'MAC, VLAN, SSID, Frequency, and Signal',
        'Username, Password, Cookie, Token, and URL',
      ],
      correctIndex: 1,
      explanation: 'Firewalls uniquely track every conversation by its source/destination IPs, source/destination ports, and transport protocol.',
    },
  },
  {
    index: 5,
    id: 'core',
    name: 'ISP Core Router',
    shortName: 'Core BGP',
    subtitle: 'Autonomous systems & route selection',
    ipLabel: 'AS64500 · BGP Edge',
    macLabel: '00:50:56:C0:00:08',
    osiLayer: 'Layer 3',
    tcpipLayer: 'Internet Layer',
    layerCategory: 'l3',
    position: [20, 0, -2.5],
    accentHex: '#f59e0b',
    summary:
      'High-speed backbone routers exchange BGP prefix tables across Autonomous Systems. Using longest-prefix match, the router steers packets down the fastest healthy fiber link — or automatically fails over to a backup route if a trunk drops.',
    analogy:
      'Like an air-traffic controller comparing weather, distance, and runway congestion to steer flights onto the quickest open corridor.',
    keySteps: [
      'Matches 93.184.216.34 against prefix 93.184.216.0/24 in the BGP table.',
      'Weighs AS-path length, latency, and real-time congestion.',
      'Primary Subsea Fiber runs at 18ms; Backup Terrestrial Link runs at 42ms.',
      'Decrements TTL again (63 → 62) before transmitting across the fiber.',
    ],
    activeHeaders: ['http', 'tls', 'tcp', 'ip', 'eth'],
    packetActionLabel: 'Choose Fiber Route',
    packetRequiredHeader: 'ip',
    packetHint: 'Steer Left for Primary Subsea Fiber (18ms) or Right for Backup Terrestrial Route (42ms).',
    cliCommand: 'show ip bgp 93.184.216.0/24',
    cliOutput: '*> 10.255.1.2  AS64500 15133 i  (metric 18ms, best)\n*  10.255.2.9  AS64500 3356 15133 i  (metric 42ms)',
    deviceRoleTitle: 'BGP Backbone Controller',
    deviceObjective: 'Balance traffic across Primary and Backup fiber links to prevent saturation.',
    deviceAbilityLabel: 'Load Balance',
    deviceAbilityHint: 'Activate ECMP split-routing across both trunks for a short surge.',
    quiz: {
      question: 'When a router has two matching routes — /16 and /24 — which one does it select?',
      options: [
        'The shorter /16 route because it covers more addresses',
        'The more specific /24 route (longest-prefix match)',
        'Whichever route was rebooted last',
        'It splits every single bit across both links',
      ],
      correctIndex: 1,
      explanation: 'Routers always prefer the most specific matching route — the longest-prefix match — even if a broader aggregate route also matches.',
    },
  },
  {
    index: 6,
    id: 'server',
    name: 'Origin Web Server',
    shortName: 'Server',
    subtitle: 'Decapsulation, TLS & HTTP 200 OK',
    ipLabel: '93.184.216.34:443',
    macLabel: 'BC:24:11:9E:44:02',
    osiLayer: 'Layers 1→7',
    tcpipLayer: 'Link → Application',
    layerCategory: 'l7',
    position: [30, 0, 5.0],
    accentHex: '#10b981',
    summary:
      'At the destination rack, the journey reverses. Each outer wrapper is stripped in order — Ethernet, IP, TCP — then TLS decrypts the bytes so the web application can execute GET /index.html and return an HTTP 200 OK response.',
    analogy:
      'Like opening the shipping crate, removing the bubble wrap, unlocking the security pouch, and finally reading the letter inside before sending a reply card.',
    keySteps: [
      'Network card checks the Ethernet CRC and strips the L2 frame.',
      'OS kernel validates IP checksum and reassembles TCP stream order.',
      'TLS terminates encryption and verifies integrity.',
      'App serves index.html with HTTP/1.1 200 OK back toward the client.',
    ],
    activeHeaders: ['http', 'tls', 'tcp', 'ip', 'eth'],
    removedHeader: 'eth',
    packetActionLabel: 'Unwrap & Deliver',
    packetRequiredHeader: 'http',
    packetHint: 'Unwrap your final headers to reveal the HTTP payload and trigger the 200 OK reply.',
    cliCommand: 'curl -I https://93.184.216.34 --resolve atlas.example:443:93.184.216.34',
    cliOutput: 'HTTP/2 200 OK\ncontent-type: text/html; charset=utf-8\nstrict-transport-security: max-age=31536000',
    deviceRoleTitle: 'Origin Service Host',
    deviceObjective: 'Decrypt valid HTTPS requests and return the proper HTTP status code.',
    deviceAbilityLabel: 'HTTP/2 Multiplex',
    deviceAbilityHint: 'Clear multiple queued requests in parallel along a single TLS stream.',
    quiz: {
      question: 'In what order does a destination web server strip headers during decapsulation?',
      options: [
        'HTTP → TLS → TCP → IP → Ethernet',
        'Ethernet → IP → TCP → TLS → HTTP',
        'IP → Ethernet → HTTP → TCP → TLS',
        'All headers remain glued inside the web page HTML',
      ],
      correctIndex: 1,
      explanation: 'Decapsulation works bottom-up (outside-in), peeling off Ethernet first, then IP, TCP, TLS, and finally reading the HTTP request.',
    },
  },
];

export const NETWORK_LINKS: LinkDef[] = [
  {
    id: 'link-0-1',
    fromStage: 0,
    toStage: 1,
    label: 'Cat6A Patch',
    medium: 'Copper Twisted-Pair',
    latencyMs: 1,
    bandwidthGbps: 1,
    layerCategory: 'l2',
  },
  {
    id: 'link-1-2',
    fromStage: 1,
    toStage: 2,
    label: 'VLAN Trunk',
    medium: '802.1Q Copper',
    latencyMs: 1,
    bandwidthGbps: 2.5,
    layerCategory: 'l2',
  },
  {
    id: 'link-2-3',
    fromStage: 2,
    toStage: 3,
    label: 'DNS Spur',
    medium: 'UDP/53 Access Link',
    latencyMs: 6,
    bandwidthGbps: 10,
    layerCategory: 'l7',
  },
  {
    id: 'link-3-4',
    fromStage: 3,
    toStage: 4,
    label: 'Edge Uplink',
    medium: 'Single-Mode Fiber',
    latencyMs: 4,
    bandwidthGbps: 10,
    layerCategory: 'l3',
  },
  {
    id: 'link-4-5',
    fromStage: 4,
    toStage: 5,
    label: 'ISP Peering',
    medium: '100G Optical Trunk',
    latencyMs: 8,
    bandwidthGbps: 100,
    layerCategory: 'l3',
  },
  {
    id: 'link-5-6',
    fromStage: 5,
    toStage: 6,
    label: 'Primary Subsea Fiber',
    medium: 'WDM Optical Cable',
    latencyMs: 18,
    bandwidthGbps: 100,
    layerCategory: 'l3',
  },
  {
    id: 'link-5-6-alt',
    fromStage: 5,
    toStage: 6,
    isAlternate: true,
    label: 'Backup Terrestrial Link',
    medium: 'Secondary Fiber Ring',
    latencyMs: 42,
    bandwidthGbps: 40,
    layerCategory: 'l3',
  },
];

export const ROLE_META: Record<
  RoleId,
  {
    id: RoleId;
    title: string;
    shortTitle: string;
    tagline: string;
    keyMechanic: string;
    accent: string;
  }
> = {
  packet: {
    id: 'packet',
    title: 'Data Packet',
    shortTitle: 'Packet',
    tagline: 'Ride the wire from laptop to server.',
    keyMechanic: 'Dodge interference, boost QoS, and toggle protocol shields at each hop.',
    accent: '#38bdf8',
  },
  device: {
    id: 'device',
    title: 'Network Device',
    shortTitle: 'Device',
    tagline: 'Operate the hardware yourself.',
    keyMechanic: 'Switch frames, rewrite NAT, resolve DNS, block probes, and balance BGP routes.',
    accent: '#f59e0b',
  },
  topdown: {
    id: 'topdown',
    title: 'Top-Down Architect',
    shortTitle: 'Top-Down',
    tagline: 'Command the entire topology.',
    keyMechanic: 'Spawn traffic bursts, sever or restore fiber links, and X-ray OSI layers.',
    accent: '#10b981',
  },
  firstperson: {
    id: 'firstperson',
    title: 'First-Person Observer',
    shortTitle: 'First-Person',
    tagline: 'Glide beside illuminated fiber trunks.',
    keyMechanic: 'Free-fly with WASD, freeze packet motion, and scan live headers mid-flight.',
    accent: '#818cf8',
  },
};

export function generateTrafficQueue(stageIndex: number): DeviceTrafficItem[] {
  switch (stageIndex) {
    case 0:
      return [
        {
          id: 'c-1',
          stageIndex: 0,
          label: 'HTTPS Page Request',
          protocol: 'HTTP/TLS',
          srcIp: '192.168.1.42',
          dstIp: '93.184.216.34',
          srcPort: 54312,
          dstPort: 443,
          macDst: '00:1A:2B:FF:01:00',
          ttl: 64,
          flags: 'SYN',
          path: '/index.html',
          isMalicious: false,
          detail: 'Browser requesting landing page.',
          expectedAction: 'encap',
          reason: 'Encapsulate all 5 headers (HTTP, TLS, TCP, IP, ETH) before leaving the laptop.',
        },
        {
          id: 'c-2',
          stageIndex: 0,
          label: 'API Telemetry POST',
          protocol: 'HTTP/TLS',
          srcIp: '192.168.1.42',
          dstIp: '93.184.216.34',
          srcPort: 54388,
          dstPort: 443,
          macDst: '00:1A:2B:FF:01:00',
          ttl: 64,
          flags: 'PSH,ACK',
          path: '/api/sync',
          isMalicious: false,
          detail: 'Encrypted JSON payload upload.',
          expectedAction: 'encap',
          reason: 'Every outbound payload must be sealed in TLS and framed with L2–L4 headers.',
        },
      ];
    case 1:
      return [
        {
          id: 's-1',
          stageIndex: 1,
          label: 'Frame to Gateway',
          protocol: 'ETH',
          srcIp: '192.168.1.42',
          dstIp: '93.184.216.34',
          srcPort: 54312,
          dstPort: 443,
          macDst: '00:1A:2B:FF:01:00',
          ttl: 64,
          flags: 'UNICAST',
          isMalicious: false,
          detail: 'Known MAC in CAM table → Port 1 (Router).',
          expectedAction: 'port1',
          reason: 'Destination MAC 00:1A:2B:FF:01:00 is learned on Port 1 (Gateway Uplink).',
        },
        {
          id: 's-2',
          stageIndex: 1,
          label: 'Frame to NAS Rack',
          protocol: 'ETH',
          srcIp: '192.168.1.42',
          dstIp: '192.168.1.80',
          srcPort: 51100,
          dstPort: 445,
          macDst: '00:1A:2B:99:12:AA',
          ttl: 64,
          flags: 'UNICAST',
          isMalicious: false,
          detail: 'Known MAC in CAM table → Port 2 (Server Farm).',
          expectedAction: 'port2',
          reason: 'Local storage traffic stays inside VLAN 10 on Port 2.',
        },
        {
          id: 's-3',
          stageIndex: 1,
          label: 'Unknown ARP Request',
          protocol: 'ARP',
          srcIp: '192.168.1.42',
          dstIp: '192.168.1.1',
          srcPort: 0,
          dstPort: 0,
          macDst: 'FF:FF:FF:FF:FF:FF',
          ttl: 1,
          flags: 'BROADCAST',
          isMalicious: false,
          detail: 'All-Fs broadcast MAC needs flooding.',
          expectedAction: 'flood',
          reason: 'FF:FF:FF:FF:FF:FF is a Layer-2 broadcast frame, so the switch floods all other ports.',
        },
      ];
    case 2:
      return [
        {
          id: 'r-1',
          stageIndex: 2,
          label: 'LAN HTTPS Outbound',
          protocol: 'TCP/IPv4',
          srcIp: '192.168.1.42',
          dstIp: '93.184.216.34',
          srcPort: 54312,
          dstPort: 443,
          macDst: '00:1B:44:11:3A:B7',
          ttl: 64,
          flags: 'SYN',
          isMalicious: false,
          detail: 'Valid private source, healthy TTL 64.',
          expectedAction: 'nat',
          reason: 'Rewrite 192.168.1.42:54312 to 203.0.113.17:41008 and decrement TTL to 63.',
        },
        {
          id: 'r-2',
          stageIndex: 2,
          label: 'Routing Loop Packet',
          protocol: 'IPv4',
          srcIp: '192.168.1.19',
          dstIp: '198.51.100.7',
          srcPort: 49902,
          dstPort: 80,
          macDst: '00:1B:44:11:3A:B7',
          ttl: 1,
          flags: 'EXPIRED',
          isMalicious: true,
          detail: 'TTL=1 becomes TTL=0 at this hop!',
          expectedAction: 'drop',
          reason: 'TTL drops to 0 on arrival; forwarding would perpetuate a routing loop.',
        },
        {
          id: 'r-3',
          stageIndex: 2,
          label: 'DNS Query Packet',
          protocol: 'UDP/53',
          srcIp: '192.168.1.42',
          dstIp: '1.1.1.1',
          srcPort: 60122,
          dstPort: 53,
          macDst: '02:42:AC:11:00:53',
          ttl: 64,
          flags: 'QUERY',
          isMalicious: false,
          detail: 'Private host asking for atlas.example.',
          expectedAction: 'nat',
          reason: 'Valid LAN query; bind a NAT port so the DNS reply returns to 192.168.1.42.',
        },
      ];
    case 3:
      return [
        {
          id: 'd-1',
          stageIndex: 3,
          label: 'Query: atlas.example',
          protocol: 'UDP/53',
          srcIp: '203.0.113.17',
          dstIp: '1.1.1.1',
          srcPort: 41010,
          dstPort: 53,
          macDst: '02:42:AC:11:00:53',
          ttl: 63,
          flags: 'RD',
          domain: 'atlas.example',
          cached: true,
          isMalicious: false,
          detail: 'Warm RAM cache hit (TTL 284s left).',
          expectedAction: 'cache',
          reason: 'atlas.example is already cached — serve 93.184.216.34 immediately.',
        },
        {
          id: 'd-2',
          stageIndex: 3,
          label: 'Query: cdn.nova-lab.org',
          protocol: 'UDP/53',
          srcIp: '203.0.113.17',
          dstIp: '1.1.1.1',
          srcPort: 41011,
          dstPort: 53,
          macDst: '02:42:AC:11:00:53',
          ttl: 63,
          flags: 'RD',
          domain: 'cdn.nova-lab.org',
          cached: false,
          isMalicious: false,
          detail: 'Not in cache! Needs Root → TLD lookup.',
          expectedAction: 'recurse',
          reason: 'Cache miss requires a recursive query across Root, .org TLD, and Authoritative servers.',
        },
        {
          id: 'd-3',
          stageIndex: 3,
          label: 'Query: maps.atlas.example',
          protocol: 'UDP/53',
          srcIp: '203.0.113.17',
          dstIp: '1.1.1.1',
          srcPort: 41015,
          dstPort: 53,
          macDst: '02:42:AC:11:00:53',
          ttl: 63,
          flags: 'RD',
          domain: 'maps.atlas.example',
          cached: false,
          isMalicious: false,
          detail: 'Fresh subdomain record missing from cache.',
          expectedAction: 'recurse',
          reason: 'Run a recursive lookup to populate the A record and cache it for future visitors.',
        },
      ];
    case 4:
      return [
        {
          id: 'f-1',
          stageIndex: 4,
          label: 'HTTPS TLS Handshake',
          protocol: 'TCP/443',
          srcIp: '203.0.113.17',
          dstIp: '93.184.216.34',
          srcPort: 41008,
          dstPort: 443,
          macDst: '00:50:56:C0:00:08',
          ttl: 62,
          flags: 'SYN',
          isMalicious: false,
          detail: 'Encrypted HTTPS matching Policy 100.',
          expectedAction: 'allow',
          reason: 'Outbound TCP port 443 is explicitly permitted by stateful ACL Policy 100.',
        },
        {
          id: 'f-2',
          stageIndex: 4,
          label: 'Rogue Telnet Probe',
          protocol: 'TCP/23',
          srcIp: '198.51.100.91',
          dstIp: '93.184.216.34',
          srcPort: 33912,
          dstPort: 23,
          macDst: '00:50:56:C0:00:08',
          ttl: 48,
          flags: 'SYN',
          isMalicious: true,
          detail: 'Plaintext legacy admin port 23 scan.',
          expectedAction: 'drop',
          reason: 'Port 23 (Telnet) sends credentials unencrypted and is blocked by edge policy.',
        },
        {
          id: 'f-3',
          stageIndex: 4,
          label: 'Spoofed Private Source',
          protocol: 'TCP/80',
          srcIp: '10.0.0.5',
          dstIp: '93.184.216.34',
          srcPort: 12004,
          dstPort: 80,
          macDst: '00:50:56:C0:00:08',
          ttl: 112,
          flags: 'SYN,ACK',
          isMalicious: true,
          detail: 'RFC 1918 private IP arriving on WAN edge!',
          expectedAction: 'drop',
          reason: 'Bogon/spoofed private addresses should never arrive from the public internet.',
        },
        {
          id: 'f-4',
          stageIndex: 4,
          label: 'DNS Reply Stream',
          protocol: 'UDP/53',
          srcIp: '1.1.1.1',
          dstIp: '203.0.113.17',
          srcPort: 53,
          dstPort: 41010,
          macDst: '00:1A:2B:FF:01:00',
          ttl: 57,
          flags: 'ESTABLISHED',
          isMalicious: false,
          detail: 'Matches active outbound query state.',
          expectedAction: 'allow',
          reason: 'Stateful tracking recognizes this as the legitimate reply to an open UDP/53 query.',
        },
      ];
    case 5:
      return [
        {
          id: 'b-1',
          stageIndex: 5,
          label: 'Low-Latency HTTPS',
          protocol: 'TCP/443',
          srcIp: '203.0.113.17',
          dstIp: '93.184.216.34',
          srcPort: 41008,
          dstPort: 443,
          macDst: 'BC:24:11:9E:44:02',
          ttl: 62,
          flags: 'PSH,ACK',
          isMalicious: false,
          detail: 'Interactive session favors 18ms Primary link.',
          expectedAction: 'primary',
          reason: 'Interactive HTTPS belongs on the low-latency Primary Subsea Fiber (18ms).',
        },
        {
          id: 'b-2',
          stageIndex: 5,
          label: 'Bulk Backup Transfer',
          protocol: 'TCP/443',
          srcIp: '203.0.113.17',
          dstIp: '93.184.216.90',
          srcPort: 41190,
          dstPort: 443,
          macDst: 'BC:24:11:9E:44:02',
          ttl: 61,
          flags: 'BULK',
          isMalicious: false,
          detail: 'Primary link high load — offload bulk stream.',
          expectedAction: 'backup',
          reason: 'Non-urgent bulk syncs keep Primary crisp when routed over the Backup Ring (42ms).',
        },
      ];
    default:
      return [
        {
          id: 'w-1',
          stageIndex: 6,
          label: 'GET /index.html',
          protocol: 'HTTP/2',
          srcIp: '203.0.113.17',
          dstIp: '93.184.216.34',
          srcPort: 41008,
          dstPort: 443,
          macDst: 'BC:24:11:9E:44:02',
          ttl: 61,
          flags: 'VALID TLS',
          path: '/index.html',
          isMalicious: false,
          detail: 'Valid decrypted request for existing page.',
          expectedAction: '200',
          reason: 'Resource exists and TLS verified — respond with HTTP 200 OK.',
        },
        {
          id: 'w-2',
          stageIndex: 6,
          label: 'GET /missing-asset.png',
          protocol: 'HTTP/2',
          srcIp: '203.0.113.17',
          dstIp: '93.184.216.34',
          srcPort: 41022,
          dstPort: 443,
          macDst: 'BC:24:11:9E:44:02',
          ttl: 61,
          flags: 'VALID TLS',
          path: '/missing-asset.png',
          isMalicious: false,
          detail: 'File does not exist on origin disk.',
          expectedAction: '404',
          reason: 'Return 404 Not Found when the requested URL path is absent.',
        },
        {
          id: 'w-3',
          stageIndex: 6,
          label: 'GET /admin/secrets',
          protocol: 'HTTP/2',
          srcIp: '198.51.100.44',
          dstIp: '93.184.216.34',
          srcPort: 50120,
          dstPort: 443,
          macDst: 'BC:24:11:9E:44:02',
          ttl: 52,
          flags: 'NO AUTH',
          path: '/admin/secrets',
          isMalicious: true,
          detail: 'Unauthenticated request to private admin path.',
          expectedAction: '403',
          reason: 'Deny access to restricted endpoints with HTTP 403 Forbidden.',
        },
      ];
  }
}

"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export interface WorkerConfig {
  id: number;
  agentKey: "SensingAgent" | "Orchestrator" | "AnalyticsAgent" | "ReportingAgent";
  bilikName: string;
  name: string;
  shortRole: string;
  zone: string;
  zoneColor: "emerald" | "indigo";
  roleDesc: string;
  pos: { x: number; z: number };
  rotY: number;
  gender: "female" | "male";
  shirtColor: number;
  innerColor: number;
  hairColor: number;
  skinColor: number;
  hasGlasses: boolean;
  hasHeadset: boolean;
  hasTie: boolean;
  hasLocalTower: boolean;
  accentHex: string;
  standbyText: string;
  screenTheme: "sensing" | "orchestrator" | "analytics" | "cloud";
}

export const WORKERS_CONFIG: WorkerConfig[] = [
  {
    id: 0,
    agentKey: "SensingAgent",
    bilikName: "BILIK 1 • SENSING",
    name: "Siti Rahma (Agen Pemindai Proaktif)",
    shortRole: "Sensing Agent",
    zone: "ZONA LOKAL",
    zoneColor: "emerald",
    roleDesc:
      "Memindai log & berkas operasional (CSV/XLSX/PDF) secara real-time, memvalidasi skema, tanggal, dan mendeteksi atribut sensitif PII.",
    pos: { x: -5.6, z: -2.6 },
    rotY: 0,
    gender: "female",
    shirtColor: 0x1e3a8a,
    innerColor: 0xf8fafc,
    hairColor: 0x1e1b18,
    skinColor: 0xf1c29b,
    hasGlasses: true,
    hasHeadset: true,
    hasTie: false,
    hasLocalTower: false,
    accentHex: "#0284c7",
    standbyText: "Memantau folder data lokal...",
    screenTheme: "sensing",
  },
  {
    id: 1,
    agentKey: "Orchestrator",
    bilikName: "BILIK 2 • ORKESTRATOR",
    name: "Budi Santoso (Orkestrator Hibrida)",
    shortRole: "Hybrid Orchestrator",
    zone: "ZONA LOKAL",
    zoneColor: "emerald",
    roleDesc:
      "Mengatur rute kerja antar-agen, menegakkan aturan Privacy Gate, dan mencatat seluruh jejak audit perpindahan data.",
    pos: { x: -1.4, z: 2.4 },
    rotY: Math.PI,
    gender: "male",
    shirtColor: 0xf8fafc,
    innerColor: 0xd97706,
    hairColor: 0x262626,
    skinColor: 0xe6b48a,
    hasGlasses: false,
    hasHeadset: false,
    hasTie: true,
    hasLocalTower: false,
    accentHex: "#d97706",
    standbyText: "Menjaga aturan Privacy Gate...",
    screenTheme: "orchestrator",
  },
  {
    id: 2,
    agentKey: "AnalyticsAgent",
    bilikName: "BILIK 3 • ANALITIK",
    name: "Andi Pratama (Agen Analitik Lokal)",
    shortRole: "Deterministic Analytics",
    zone: "ZONA LOKAL",
    zoneColor: "emerald",
    roleDesc:
      "Mengeksekusi skrip Python statistik secara deterministik di sandbox lokal serta melakukan masking atribut PII.",
    pos: { x: -5.6, z: 2.4 },
    rotY: Math.PI,
    gender: "male",
    shirtColor: 0x0f766e,
    innerColor: 0xe2e8f0,
    hairColor: 0x171717,
    skinColor: 0xebb992,
    hasGlasses: true,
    hasHeadset: false,
    hasTie: false,
    hasLocalTower: true,
    accentHex: "#0d9488",
    standbyText: "Python Sandbox lokal siap...",
    screenTheme: "analytics",
  },
  {
    id: 3,
    agentKey: "ReportingAgent",
    bilikName: "BILIK 4 • CLOUD & HITL",
    name: "Nadia Putri (Agen Pelaporan & HITL)",
    shortRole: "Cloud Reporting & HITL",
    zone: "ZONA CLOUD & HITL",
    zoneColor: "indigo",
    roleDesc:
      "Menyintesis agregat anonim dari Privacy Gate menjadi ringkasan eksekutif (Gemini) dan menyiapkannya untuk verifikasi pimpinan (HITL).",
    pos: { x: 4.8, z: 0.0 },
    rotY: -Math.PI * 0.5,
    gender: "female",
    shirtColor: 0x6d28d9,
    innerColor: 0xf5f3ff,
    hairColor: 0x2c1b18,
    skinColor: 0xf3c6a5,
    hasGlasses: false,
    hasHeadset: false,
    hasTie: false,
    hasLocalTower: false,
    accentHex: "#6366f1",
    standbyText: "Menunggu agregat anonim...",
    screenTheme: "cloud",
  },
];

export interface WorkerRuntimeState {
  isActive: boolean;
  statusText: string;
}

export interface PacketCommand {
  nonce: number;
  fromId: number;
  toId: number;
  colorHex: number;
  duration: number;
  crossesGate?: boolean;
}

export type CameraPreset = "overview" | "bilik0" | "bilik1" | "bilik2" | "bilik3";

interface AgentScene3DProps {
  workerStates: Record<number, WorkerRuntimeState>;
  selectedWorkerId: number | null;
  cameraPreset: CameraPreset;
  packetCommand: PacketCommand | null;
  onSelectWorker: (id: number) => void;
}

interface DynamicScreen {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  theme: WorkerConfig["screenTheme"];
  index: number;
  isActive: boolean;
}

interface ProjectedPos {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

interface WorkerRig {
  upperBody: THREE.Group;
  headGroup: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  ring: THREE.Mesh;
}

function createTileFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 0, 128, 128);
  ctx.strokeRect(0, 128, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 6);
  return tex;
}

function createNameplateTexture(text: string, bgHex: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 48;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 48);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 18px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 25);
  return new THREE.CanvasTexture(c);
}

function drawScreenFrame(s: DynamicScreen, t: number) {
  const { ctx, canvas, theme, index, isActive } = s;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle =
    theme === "cloud" ? "#312e81" : theme === "analytics" ? "#115e59" : "#1e293b";
  ctx.fillRect(0, 0, w, 18);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "bold 9px monospace";

  const titleMap: Record<WorkerConfig["screenTheme"], string> = {
    sensing: index === 0 ? "SENSING_STREAM.LOG" : "PII_SCANNER_V2",
    orchestrator: index === 0 ? "HYBRID_ROUTER.SYS" : "PRIVACY_GATE_AUDIT",
    analytics: index === 0 ? "KPI_ENGINE.PY" : "LOCAL_SANDBOX",
    cloud: index === 0 ? "EXEC_REPORT.DOCX" : "HITL_PREVIEW",
  };
  ctx.fillText(titleMap[theme], 8, 12);

  if (index === 0) {
    const lines =
      theme === "analytics"
        ? [
            "import pandas as pd",
            "df = load_local_secure()",
            'kpi = df.groupby("unit").mean()',
            "assert hallucination == 0",
            'mask_pii(df, cols=["nip"])',
            "export_anon_json(kpi)",
          ]
        : theme === "sensing"
        ? [
            "[WATCH] /data/incoming/",
            "[OK] schema_valid: True",
            "[WARN] PII detected",
            "[TAG] sensitivity=HIGH",
            "[PUSH] -> Orchestrator",
            "[SYNC] latency: <20ms",
          ]
        : theme === "orchestrator"
        ? [
            "ROUTE: LOCAL_ON_PREMISE",
            "GATE: EGRESS_INSPECTOR",
            "BLOCK: raw_pii_fields",
            "ALLOW: anon_aggregates",
            "AUDIT: hash_sha256_ok",
            "STATUS: PROTECTED",
          ]
        : [
            "# RINGKASAN EKSEKUTIF",
            "LLM: Gemini 3.5 Flash",
            "Efisiensi: >89%",
            "Akurasi: 100% Lokal",
            "Status: Siap HITL",
            "PII Cloud: 0 Detected",
          ];

    ctx.font = "9px monospace";
    lines.forEach((line, i) => {
      const y = 34 + i * 17;
      ctx.fillStyle =
        theme === "cloud"
          ? i === 0
            ? "#c4b5fd"
            : "#e2e8f0"
          : i % 2 === 0
          ? "#34d399"
          : "#93c5fd";
      const blink = isActive && Math.floor(t * 6) % 6 === i ? " ▋" : "";
      ctx.fillText(line + blink, 10, y);
    });
  } else {
    const colors =
      theme === "cloud"
        ? ["#818cf8", "#a78bfa", "#34d399", "#60a5fa"]
        : ["#10b981", "#0ea5e9", "#f59e0b", "#14b8a6"];
    for (let i = 0; i < 4; i++) {
      const bh = 28 + Math.sin(t * (isActive ? 5 : 1.2) + i * 1.3) * 18 + i * 8;
      ctx.fillStyle = colors[i];
      ctx.fillRect(24 + i * 54, h - 22 - bh, 32, bh);
    }
    ctx.fillStyle = "#94a3b8";
    ctx.font = "8px sans-serif";
    ctx.fillText(isActive ? "LIVE PROCESSING..." : "MONITORING STANDBY", 12, h - 7);
  }
  s.texture.needsUpdate = true;
}

function addPartitionWall(
  parent: THREE.Group,
  x: number,
  z: number,
  width: number,
  rotY: number,
  panelMat: THREE.MeshStandardMaterial,
  glassMat: THREE.MeshStandardMaterial,
  trimMat: THREE.MeshStandardMaterial
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const lower = new THREE.Mesh(new THREE.BoxGeometry(width, 1.2, 0.08), panelMat);
  lower.position.y = 0.6;
  lower.castShadow = true;
  lower.receiveShadow = true;
  g.add(lower);

  const upper = new THREE.Mesh(new THREE.BoxGeometry(width - 0.08, 0.62, 0.03), glassMat);
  upper.position.y = 1.51;
  g.add(upper);

  const midRail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, 0.09), trimMat);
  midRail.position.y = 1.21;
  g.add(midRail);

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.045, 0.09), trimMat);
  topRail.position.y = 1.83;
  g.add(topRail);

  parent.add(g);
}

function addMonitor(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  screenTex: THREE.CanvasTexture
) {
  const m = new THREE.Group();
  m.position.set(x, y, z);
  m.rotation.y = rotY;

  const stand = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.22, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x334155 })
  );
  stand.position.y = 0.11;
  m.add(stand);

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.45, 0.045),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 })
  );
  frame.position.y = 0.36;
  frame.castShadow = true;
  m.add(frame);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.7, 0.39),
    new THREE.MeshBasicMaterial({ map: screenTex })
  );
  screen.position.set(0, 0.36, 0.025);
  m.add(screen);

  parent.add(m);
}

function buildOfficePlant(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.24, 0.55, 16),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6 })
  );
  pot.position.y = 0.275;
  pot.castShadow = true;
  g.add(pot);

  const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.65 });
  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.28 + (i === 0 ? 0.1 : 0), 0),
      leafMat
    );
    leaf.position.set(Math.cos(i * 1.6) * 0.16, 0.78 + i * 0.12, Math.sin(i * 1.6) * 0.16);
    leaf.castShadow = true;
    g.add(leaf);
  }
  return g;
}

function buildArticulatedWorker(cfg: WorkerConfig) {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: cfg.skinColor, roughness: 0.55 });
  const outfitMat = new THREE.MeshStandardMaterial({ color: cfg.shirtColor, roughness: 0.6 });
  const innerMat = new THREE.MeshStandardMaterial({ color: cfg.innerColor, roughness: 0.5 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  const hairMat = new THREE.MeshStandardMaterial({ color: cfg.hairColor, roughness: 0.7 });

  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.3), pantsMat);
  hips.position.set(0, 0.08, 0);
  group.add(hips);

  [-0.12, 0.12].forEach((lx) => {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.42), pantsMat);
    thigh.position.set(lx, 0.08, -0.22);
    group.add(thigh);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.12), pantsMat);
    shin.position.set(lx, -0.15, -0.38);
    group.add(shin);
  });

  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.16, 0);
  group.add(upperBody);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.24), outfitMat);
  torso.position.y = 0.26;
  torso.castShadow = true;
  upperBody.add(torso);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.25), innerMat);
  collar.position.set(0, 0.26, -0.005);
  upperBody.add(collar);

  if (cfg.hasTie) {
    const tie = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.34, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xd97706 })
    );
    tie.position.set(0, 0.26, -0.135);
    upperBody.add(tie);
  }

  const idCard = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.11, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xffffff })
  );
  idCard.position.set(0.11, 0.24, -0.135);
  upperBody.add(idCard);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 12), skinMat);
  neck.position.y = 0.56;
  upperBody.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0);
  upperBody.add(headGroup);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.28, 0.27), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.1, 0.29), hairMat);
  hairTop.position.set(0, 0.14, 0.01);
  headGroup.add(hairTop);

  const hairBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.29, cfg.gender === "female" ? 0.36 : 0.18, 0.09),
    hairMat
  );
  hairBack.position.set(0, cfg.gender === "female" ? -0.04 : 0.05, 0.12);
  headGroup.add(hairBack);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  [-0.06, 0.06].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.02), eyeMat);
    eye.position.set(ex, 0.01, -0.14);
    headGroup.add(eye);
  });

  if (cfg.hasGlasses) {
    const gMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    const rimL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.02), gMat);
    rimL.position.set(-0.06, 0.01, -0.145);
    const rimR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.02), gMat);
    rimR.position.set(0.06, 0.01, -0.145);
    headGroup.add(rimL, rimR);
  }

  if (cfg.hasHeadset) {
    const hsMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.06), hsMat);
    band.position.y = 0.19;
    const earL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10), hsMat);
    earL.rotation.z = Math.PI / 2;
    earL.position.set(-0.15, 0.01, 0);
    const earR = earL.clone();
    earR.position.x = 0.15;
    headGroup.add(band, earL, earR);
  }

  const createArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.28, 0.44, 0);
    upperBody.add(shoulder);

    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.11), outfitMat);
    upperArm.position.set(0, -0.12, -0.06);
    upperArm.rotation.x = 0.35;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.22, -0.14);
    shoulder.add(forearmPivot);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.095, 0.32), outfitMat);
    forearm.position.set(-side * 0.05, -0.02, -0.16);
    forearm.castShadow = true;
    forearmPivot.add(forearm);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.06, 0.1), skinMat);
    hand.position.set(-side * 0.07, -0.03, -0.34);
    forearmPivot.add(hand);

    return forearmPivot;
  };

  const leftForearm = createArm(-1);
  const rightForearm = createArm(1);

  return { group, upperBody, headGroup, leftForearm, rightForearm };
}

export default function AgentScene3D({
  workerStates,
  selectedWorkerId,
  cameraPreset,
  packetCommand,
  onSelectWorker,
}: AgentScene3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [labels, setLabels] = useState<ProjectedPos[]>([]);

  const workerStatesRef = useRef(workerStates);
  const selectedIdRef = useRef(selectedWorkerId);
  const onSelectRef = useRef(onSelectWorker);
  const camTargetRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; active: boolean }>({
    pos: new THREE.Vector3(1.5, 11.5, 14.5),
    target: new THREE.Vector3(-0.5, 0.8, 0),
    active: false,
  });
  const packetStateRef = useRef<{
    mesh: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
    from: THREE.Vector3;
    to: THREE.Vector3;
    start: number;
    duration: number;
    crossesGate: boolean;
    transformed: boolean;
  } | null>(null);
  const lastPacketNonceRef = useRef<number>(-1);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const gateFlashRef = useRef<number>(0);

  workerStatesRef.current = workerStates;
  selectedIdRef.current = selectedWorkerId;
  onSelectRef.current = onSelectWorker;

  // React to camera preset changes
  useEffect(() => {
    if (cameraPreset === "overview") {
      camTargetRef.current = {
        pos: new THREE.Vector3(1.5, 11.5, 14.5),
        target: new THREE.Vector3(-0.5, 0.8, 0),
        active: true,
      };
    } else {
      const idx = parseInt(cameraPreset.replace("bilik", ""), 10);
      const cfg = WORKERS_CONFIG[idx];
      if (!cfg) return;
      const offset =
        idx === 3 ? new THREE.Vector3(-4.2, 3.2, 3.6) : new THREE.Vector3(2.8, 3.2, 4.2);
      camTargetRef.current = {
        pos: new THREE.Vector3(cfg.pos.x + offset.x, offset.y, cfg.pos.z + offset.z),
        target: new THREE.Vector3(cfg.pos.x, 1.0, cfg.pos.z),
        active: true,
      };
    }
  }, [cameraPreset]);

  // Spawn animated 3D packet when command arrives
  useEffect(() => {
    if (!packetCommand || packetCommand.nonce === lastPacketNonceRef.current || !sceneRef.current) {
      return;
    }
    lastPacketNonceRef.current = packetCommand.nonce;
    const scene = sceneRef.current;

    if (packetStateRef.current) {
      scene.remove(packetStateRef.current.mesh);
      packetStateRef.current = null;
    }

    const fromCfg = WORKERS_CONFIG[packetCommand.fromId];
    const toCfg = WORKERS_CONFIG[packetCommand.toId];
    if (!fromCfg || !toCfg) return;

    const from = new THREE.Vector3(fromCfg.pos.x, 1.4, fromCfg.pos.z);
    const to = new THREE.Vector3(toCfg.pos.x, 1.4, toCfg.pos.z);
    const mat = new THREE.MeshStandardMaterial({
      color: packetCommand.colorHex,
      emissive: packetCommand.colorHex,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 1), mat);
    mesh.position.copy(from);
    scene.add(mesh);

    packetStateRef.current = {
      mesh,
      mat,
      from,
      to,
      start: performance.now(),
      duration: packetCommand.duration,
      crossesGate: Boolean(packetCommand.crossesGate),
      transformed: false,
    };
  }, [packetCommand]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 640;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe9eff6);
    scene.fog = new THREE.Fog(0xe9eff6, 26, 56);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(1.5, 11.5, 14.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minDistance = 4.5;
    controls.maxDistance = 28;
    controls.target.set(-0.5, 0.8, 0);
    controls.addEventListener("start", () => {
      camTargetRef.current.active = false;
    });

    // Lighting
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.9);
    hemiLight.position.set(0, 20, 0);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfffbeb, 0.78);
    dirLight.position.set(10, 18, 12);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 45;
    const d = 14;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0xe0e7ff, 0.35);
    fillLight.position.set(-12, 8, -8);
    scene.add(fillLight);

    // Tile floor & zones
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(18.4, 0.4, 11.2),
      new THREE.MeshStandardMaterial({ map: createTileFloorTexture(), roughness: 0.75 })
    );
    floor.position.set(-0.2, -0.2, 0);
    floor.receiveShadow = true;
    scene.add(floor);

    const localZone = new THREE.Mesh(
      new THREE.BoxGeometry(9.8, 0.03, 10.2),
      new THREE.MeshStandardMaterial({ color: 0xd1fae5, roughness: 0.8 })
    );
    localZone.position.set(-3.8, 0.015, 0);
    localZone.receiveShadow = true;
    scene.add(localZone);

    const cloudZone = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.03, 10.2),
      new THREE.MeshStandardMaterial({ color: 0xe0e7ff, roughness: 0.8 })
    );
    cloudZone.position.set(5.0, 0.015, 0);
    cloudZone.receiveShadow = true;
    scene.add(cloudZone);

    // Modern walls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(18.4, 3.6, 0.24), wallMat);
    backWall.position.set(-0.2, 1.8, -5.5);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.6, 11.2), wallMat);
    leftWall.position.set(-9.3, 1.8, 0);
    leftWall.receiveShadow = true;
    scene.add(leftWall);

    // Holographic Privacy Gate
    const gateGroup = new THREE.Group();
    gateGroup.position.set(1.35, 0, 0);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.45,
      roughness: 0.3,
    });
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.3, 0.24), frameMat);
    p1.position.set(0, 1.65, -4.9);
    p1.castShadow = true;
    const p2 = p1.clone();
    p2.position.set(0, 1.65, 4.9);
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 10.05), frameMat);
    topBeam.position.set(0, 3.3, 0);
    topBeam.castShadow = true;
    const glowBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.07, 9.6),
      new THREE.MeshBasicMaterial({ color: 0x10b981 })
    );
    glowBar.position.set(0, 3.16, 0);

    const gateCurtainMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
    });
    const gateCurtain = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 3.1), gateCurtainMat);
    gateCurtain.rotation.y = Math.PI / 2;
    gateCurtain.position.set(0, 1.58, 0);
    gateGroup.add(p1, p2, topBeam, glowBar, gateCurtain);
    scene.add(gateGroup);

    // Plants
    scene.add(buildOfficePlant(-8.4, -4.6));
    scene.add(buildOfficePlant(-8.4, 4.5));
    scene.add(buildOfficePlant(7.7, -4.6));
    scene.add(buildOfficePlant(7.7, 4.5));

    // Cubicles & workers
    const dynamicScreens: DynamicScreen[] = [];
    const workerRigs: Record<number, WorkerRig> = {};
    const clickableMeshes: THREE.Object3D[] = [];

    const makeScreenTex = (theme: WorkerConfig["screenTheme"], index: number) => {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 144;
      const ctx = canvas.getContext("2d")!;
      const texture = new THREE.CanvasTexture(canvas);
      const s: DynamicScreen = { canvas, ctx, texture, theme, index, isActive: false };
      drawScreenFrame(s, 0);
      dynamicScreens.push(s);
      return texture;
    };

    WORKERS_CONFIG.forEach((cfg) => {
      const cubicle = new THREE.Group();
      cubicle.position.set(cfg.pos.x, 0, cfg.pos.z);
      cubicle.rotation.y = cfg.rotY;

      const panelMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc7, roughness: 0.85 });
      const trimMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.4,
        metalness: 0.2,
      });
      const glassMat = new THREE.MeshStandardMaterial({
        color: cfg.zoneColor === "indigo" ? 0xe0e7ff : 0xd1fae5,
        transparent: true,
        opacity: 0.42,
        roughness: 0.15,
      });

      addPartitionWall(cubicle, 0, -1.25, 3.1, 0, panelMat, glassMat, trimMat);
      addPartitionWall(cubicle, -1.55, -0.05, 2.4, Math.PI / 2, panelMat, glassMat, trimMat);
      addPartitionWall(cubicle, 1.55, -0.05, 2.4, Math.PI / 2, panelMat, glassMat, trimMat);

      const nameplate = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.26, 0.06),
        new THREE.MeshBasicMaterial({ map: createNameplateTexture(cfg.bilikName, cfg.accentHex) })
      );
      nameplate.position.set(0, 1.98, -1.22);
      cubicle.add(nameplate);

      // Desk
      const deskTop = new THREE.Mesh(
        new THREE.BoxGeometry(2.55, 0.08, 1.05),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 })
      );
      deskTop.position.set(0, 0.76, -0.58);
      deskTop.castShadow = true;
      deskTop.receiveShadow = true;
      cubicle.add(deskTop);

      const legMat = new THREE.MeshStandardMaterial({
        color: 0x475569,
        metalness: 0.35,
        roughness: 0.4,
      });
      [
        [-1.18, -0.15],
        [1.18, -0.15],
        [-1.18, -1.0],
        [1.18, -1.0],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.76, 0.07), legMat);
        leg.position.set(lx, 0.38, lz);
        leg.castShadow = true;
        cubicle.add(leg);
      });

      // Dual dynamic monitors
      addMonitor(cubicle, -0.42, 0.8, -0.88, 0.14, makeScreenTex(cfg.screenTheme, 0));
      addMonitor(cubicle, 0.42, 0.8, -0.88, -0.14, makeScreenTex(cfg.screenTheme, 1));

      // Keyboard, mouse, mug, folders, lamp
      const kb = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.025, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
      );
      kb.position.set(-0.05, 0.815, -0.35);
      cubicle.add(kb);

      const mouseMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.025, 0.12),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
      );
      mouseMesh.position.set(0.38, 0.815, -0.35);
      cubicle.add(mouseMesh);

      const mug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.048, 0.11, 14),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
      );
      mug.position.set(0.92, 0.855, -0.32);
      mug.castShadow = true;
      cubicle.add(mug);

      [0x3b82f6, 0xf59e0b, 0x10b981].forEach((fc, idx) => {
        const doc = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.03, 0.42),
          new THREE.MeshStandardMaterial({ color: fc, roughness: 0.7 })
        );
        doc.position.set(-0.98, 0.815 + idx * 0.032, -0.4);
        doc.rotation.y = (idx - 1) * 0.08;
        cubicle.add(doc);
      });

      const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.03, 14), legMat);
      lampBase.position.set(-1.05, 0.815, -0.85);
      const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), legMat);
      lampStem.position.set(-1.05, 1.02, -0.85);
      const lampHead = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 0.12, 14),
        new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          emissive: 0xfef08a,
          emissiveIntensity: 0.4,
        })
      );
      lampHead.position.set(-0.98, 1.22, -0.82);
      lampHead.rotation.z = -0.4;
      cubicle.add(lampBase, lampStem, lampHead);

      if (cfg.hasLocalTower) {
        const tower = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.52, 0.45),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.4 })
        );
        tower.position.set(1.02, 1.06, -0.78);
        tower.castShadow = true;
        const led = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.04, 0.02),
          new THREE.MeshBasicMaterial({ color: 0x2dd4bf })
        );
        led.position.set(1.02, 1.22, -0.55);
        cubicle.add(tower, led);
      }

      // Swivel Chair
      const chair = new THREE.Group();
      chair.position.set(0, 0, 0.25);
      const chairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
      const chromeMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.7,
        roughness: 0.25,
      });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 10), chromeMat);
      pole.position.y = 0.24;
      chair.add(pole);
      for (let i = 0; i < 5; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.035, 0.045), chromeMat);
        const ang = (i / 5) * Math.PI * 2;
        spoke.position.set(Math.cos(ang) * 0.16, 0.05, Math.sin(ang) * 0.16);
        spoke.rotation.y = -ang;
        chair.add(spoke);
      }
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.52), chairMat);
      seat.position.y = 0.48;
      seat.castShadow = true;
      const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.68, 0.08), chairMat);
      backrest.position.set(0, 0.84, 0.24);
      backrest.castShadow = true;
      chair.add(seat, backrest);
      cubicle.add(chair);

      // Articulated worker
      const w = buildArticulatedWorker(cfg);
      w.group.position.set(0, 0.52, 0.22);
      cubicle.add(w.group);

      // Active/Selection ring
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.35, 1.52, 36),
        new THREE.MeshBasicMaterial({
          color: cfg.accentHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.05, -0.1);
      cubicle.add(ring);

      const hitbox = new THREE.Mesh(
        new THREE.BoxGeometry(3.1, 2.2, 2.5),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitbox.position.set(0, 1.1, -0.1);
      hitbox.userData.workerId = cfg.id;
      cubicle.add(hitbox);
      clickableMeshes.push(hitbox);

      scene.add(cubicle);

      workerRigs[cfg.id] = {
        upperBody: w.upperBody,
        headGroup: w.headGroup,
        leftForearm: w.leftForearm,
        rightForearm: w.rightForearm,
        ring,
      };
    });

    // Click picking
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        onSelectRef.current(hits[0].object.userData.workerId as number);
      }
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 640;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    const zoneAnchors = [
      { id: "z-local", pos: new THREE.Vector3(-3.8, 0.2, -4.9) },
      { id: "z-cloud", pos: new THREE.Vector3(5.0, 0.2, -4.9) },
      { id: "z-gate", pos: new THREE.Vector3(1.35, 3.65, 0) },
    ];

    const clock = new THREE.Clock();
    let rafId = 0;
    let lastScreenUpdate = 0;
    let lastLabelUpdate = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const now = performance.now();

      if (camTargetRef.current.active) {
        camera.position.lerp(camTargetRef.current.pos, 0.08);
        controls.target.lerp(camTargetRef.current.target, 0.08);
        if (camera.position.distanceTo(camTargetRef.current.pos) < 0.05) {
          camTargetRef.current.active = false;
        }
      }
      controls.update();

      // Update flying 3D packet
      const pkt = packetStateRef.current;
      if (pkt) {
        const pT = Math.min(1, (now - pkt.start) / pkt.duration);
        const ease = pT < 0.5 ? 2 * pT * pT : -1 + (4 - 2 * pT) * pT;
        const p = new THREE.Vector3().lerpVectors(pkt.from, pkt.to, ease);
        p.y += Math.sin(ease * Math.PI) * 1.6;
        pkt.mesh.position.copy(p);
        pkt.mesh.rotation.y += 0.1;

        if (pkt.crossesGate && !pkt.transformed && p.x >= 1.25) {
          pkt.transformed = true;
          pkt.mat.color.setHex(0x10b981);
          pkt.mat.emissive.setHex(0x34d399);
          gateFlashRef.current = 1.0;
        }
        if (pT >= 1) {
          scene.remove(pkt.mesh);
          packetStateRef.current = null;
        }
      }

      // Animate workers
      const currentStates = workerStatesRef.current;
      const selected = selectedIdRef.current;
      WORKERS_CONFIG.forEach((cfg, idx) => {
        const rig = workerRigs[cfg.id];
        const st = currentStates[cfg.id];
        if (!rig) return;
        const isActive = Boolean(st?.isActive);
        if (isActive) {
          rig.upperBody.rotation.x = 0.14 + Math.sin(t * 6 + idx) * 0.025;
          rig.headGroup.rotation.y = Math.sin(t * 3.5 + idx) * 0.22;
          rig.headGroup.rotation.x = 0.08 + Math.sin(t * 7) * 0.04;
          rig.leftForearm.rotation.x = Math.sin(t * 20 + idx) * 0.12;
          rig.rightForearm.rotation.x = Math.cos(t * 20 + idx) * 0.12;
          (rig.ring.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(t * 6) * 0.2;
        } else {
          rig.upperBody.rotation.x = 0.03 + Math.sin(t * 1.8 + idx) * 0.015;
          rig.headGroup.rotation.y = Math.sin(t * 0.7 + idx * 1.7) * 0.18;
          rig.headGroup.rotation.x = 0.02;
          rig.leftForearm.rotation.x = Math.sin(t * 4.5 + idx) * 0.03;
          rig.rightForearm.rotation.x = Math.cos(t * 4.5 + idx) * 0.03;
          (rig.ring.material as THREE.MeshBasicMaterial).opacity = selected === cfg.id ? 0.35 : 0;
        }
      });

      // Dynamic monitor textures (~10fps)
      if (now - lastScreenUpdate > 100) {
        dynamicScreens.forEach((s) => {
          const wCfg = WORKERS_CONFIG.find((c) => c.screenTheme === s.theme);
          s.isActive = Boolean(wCfg && currentStates[wCfg.id]?.isActive);
          drawScreenFrame(s, t);
        });
        lastScreenUpdate = now;
      }

      // Privacy Gate pulse
      if (gateFlashRef.current > 0.01) {
        gateFlashRef.current *= 0.93;
        gateCurtainMat.opacity = 0.15 + gateFlashRef.current * 0.48;
      } else {
        gateCurtainMat.opacity = 0.12 + Math.sin(t * 2.5) * 0.03;
      }

      renderer.render(scene, camera);

      if (now - lastLabelUpdate > 45) {
        lastLabelUpdate = now;
        const w = container.clientWidth || 960;
        const h = container.clientHeight || 640;
        const projected: ProjectedPos[] = [
          ...zoneAnchors.map((z) => {
            const p = z.pos.clone().project(camera);
            return {
              id: z.id,
              x: (p.x * 0.5 + 0.5) * w,
              y: (-p.y * 0.5 + 0.5) * h,
              visible: p.z < 1,
            };
          }),
          ...WORKERS_CONFIG.map((cfg) => {
            const p = new THREE.Vector3(cfg.pos.x, 2.35, cfg.pos.z).project(camera);
            return {
              id: `w-${cfg.id}`,
              x: (p.x * 0.5 + 0.5) * w,
              y: (-p.y * 0.5 + 0.5) * h,
              visible: p.z < 1,
            };
          }),
        ];
        setLabels(projected);
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  const getLabel = (id: string) => labels.find((l) => l.id === id);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-slate-200 bg-[#e9eff6] shadow-md">
      <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Zone Badges */}
      {[
        { id: "z-local", text: "ZONA LOKAL (ON-PREMISE)", cls: "bg-emerald-600/90 text-white" },
        { id: "z-cloud", text: "ZONA CLOUD & HITL", cls: "bg-indigo-600/90 text-white" },
        {
          id: "z-gate",
          text: "PRIVACY GATE • Masking PII",
          cls: "bg-slate-900/90 text-emerald-300 border border-emerald-400/50",
        },
      ].map((z) => {
        const pos = getLabel(z.id);
        if (!pos?.visible) return null;
        return (
          <div
            key={z.id}
            style={{ left: `${pos.x}px`, top: `${pos.y}px`, transform: "translate(-50%, -50%)" }}
            className={`pointer-events-none absolute whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-extrabold tracking-wider shadow-md ${z.cls}`}
          >
            {z.text}
          </div>
        );
      })}

      {/* Floating Worker Status Bubbles */}
      {WORKERS_CONFIG.map((cfg) => {
        const pos = getLabel(`w-${cfg.id}`);
        if (!pos?.visible) return null;
        const st = workerStates[cfg.id];
        return (
          <button
            key={cfg.id}
            onClick={() => onSelectWorker(cfg.id)}
            style={{ left: `${pos.x}px`, top: `${pos.y}px`, transform: "translate(-50%, -100%)" }}
            className={`absolute max-w-[205px] rounded-xl border px-2.5 py-1.5 text-left shadow-lg backdrop-blur transition hover:-translate-y-[106%] ${
              selectedWorkerId === cfg.id
                ? "border-slate-900 bg-white ring-2 ring-slate-900/20"
                : "border-white/90 bg-white/85"
            }`}
          >
            <div className="flex items-center gap-1.5">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  st?.isActive ? "animate-ping bg-emerald-500" : "bg-slate-400"
                }`}
              />
              <span className="truncate text-[10px] font-extrabold text-slate-900">
                {cfg.shortRole}
              </span>
            </div>
            <div className="mt-0.5 truncate text-[9.5px] font-medium text-slate-600">
              {st?.statusText ?? cfg.standbyText}
            </div>
          </button>
        );
      })}
    </div>
  );
}

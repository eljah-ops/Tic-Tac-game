import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CELL_COORDS,
  type BoardState,
  type GameWinner,
  type SymbolMark,
} from '../lib/gameEngine';

export type BoardTheme = 'classic' | 'minimalist' | 'neon';
export type CameraPreset = 'iso' | 'top' | 'low';

interface GameBoard3DProps {
  board: BoardState;
  winningLine: number[] | null;
  lastMoveCell: number | null;
  canPlay: boolean;
  mySymbol: SymbolMark | null;
  isPreviewing: boolean;
  winner: GameWinner;
  theme: BoardTheme;
  cameraPreset: CameraPreset;
  cameraPresetNonce: number;
  onCellClick: (index: number) => void;
  busy: boolean;
}

interface ThemePalette {
  bg: number;
  fog: number;
  plinthOuter: number;
  plinthTrim: number;
  tileBase: number;
  tileHover: number;
  tileLast: number;
  tileWinX: number;
  tileWinO: number;
  gridBar: number;
  coordBg: string;
  coordText: string;
  xColor: number;
  xEmissive: number;
  xEmissiveIntensity: number;
  xCollar: number;
  oColor: number;
  oEmissive: number;
  oEmissiveIntensity: number;
  oInner: number;
  pieceBase: number;
  winBeamX: number;
  winBeamO: number;
  keyIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  isDark: boolean;
}

const THEME_PALETTES: Record<BoardTheme, ThemePalette> = {
  classic: {
    bg: 0xeaf0f6,
    fog: 0xeaf0f6,
    plinthOuter: 0x1e293b,
    plinthTrim: 0x94a3b8,
    tileBase: 0xffffff,
    tileHover: 0xe0ecff,
    tileLast: 0xf1f5f9,
    tileWinX: 0xdbeafe,
    tileWinO: 0xffe4e6,
    gridBar: 0xcbd5e1,
    coordBg: '#ffffff',
    coordText: '#64748b',
    xColor: 0x2563eb,
    xEmissive: 0x000000,
    xEmissiveIntensity: 0,
    xCollar: 0x1d4ed8,
    oColor: 0xe11d48,
    oEmissive: 0x000000,
    oEmissiveIntensity: 0,
    oInner: 0xbe123c,
    pieceBase: 0xf8fafc,
    winBeamX: 0x2563eb,
    winBeamO: 0xe11d48,
    keyIntensity: 2.1,
    hemiSky: 0xffffff,
    hemiGround: 0x94a3b8,
    hemiIntensity: 0.75,
    isDark: false,
  },
  minimalist: {
    bg: 0xf4f4f5,
    fog: 0xf4f4f5,
    plinthOuter: 0xe4e4e7,
    plinthTrim: 0xd4d4d8,
    tileBase: 0xffffff,
    tileHover: 0xf4f4f5,
    tileLast: 0xfafafa,
    tileWinX: 0x18181b,
    tileWinO: 0x27272a,
    gridBar: 0xd4d4d8,
    coordBg: '#ffffff',
    coordText: '#71717a',
    xColor: 0x18181b,
    xEmissive: 0x000000,
    xEmissiveIntensity: 0,
    xCollar: 0x3f3f46,
    oColor: 0x52525b,
    oEmissive: 0x000000,
    oEmissiveIntensity: 0,
    oInner: 0x71717a,
    pieceBase: 0xe4e4e7,
    winBeamX: 0x09090b,
    winBeamO: 0x52525b,
    keyIntensity: 1.9,
    hemiSky: 0xffffff,
    hemiGround: 0xd4d4d8,
    hemiIntensity: 0.85,
    isDark: false,
  },
  neon: {
    bg: 0x060913,
    fog: 0x060913,
    plinthOuter: 0x0f172a,
    plinthTrim: 0x1e293b,
    tileBase: 0x111827,
    tileHover: 0x16243b,
    tileLast: 0x172033,
    tileWinX: 0x083344,
    tileWinO: 0x500724,
    gridBar: 0x1e293b,
    coordBg: '#111827',
    coordText: '#64748b',
    xColor: 0x22d3ee,
    xEmissive: 0x0891b2,
    xEmissiveIntensity: 0.85,
    xCollar: 0x06b6d4,
    oColor: 0xf472b6,
    oEmissive: 0xdb2777,
    oEmissiveIntensity: 0.85,
    oInner: 0xec4899,
    pieceBase: 0x0f172a,
    winBeamX: 0x22d3ee,
    winBeamO: 0xf472b6,
    keyIntensity: 1.5,
    hemiSky: 0x93c5fd,
    hemiGround: 0x020617,
    hemiIntensity: 0.55,
    isDark: true,
  },
};

const CELL_SPACING = 1.48;
const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  iso: { pos: [0, 5.2, 5.5], target: [0, 0.1, 0] },
  top: { pos: [0, 7.2, 0.45], target: [0, 0, 0] },
  low: { pos: [3.8, 2.7, 5.0], target: [0, 0.15, 0] },
};

function cellToWorld(index: number): [number, number] {
  const col = index % 3;
  const row = Math.floor(index / 3);
  return [(col - 1) * CELL_SPACING, (row - 1) * CELL_SPACING];
}

function createCoordinateTexture(label: string, textColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillStyle = textColor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(label, 14, 14);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 24, 128, 128, 124);
    grad.addColorStop(0, 'rgba(2, 6, 23, 0.42)');
    grad.addColorStop(0.65, 'rgba(2, 6, 23, 0.16)');
    grad.addColorStop(1, 'rgba(2, 6, 23, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

/**
 * Composite 4-part 3D X piece: beveled circular base plinth, two beveled diagonal bars,
 * and a chamfered center collar.
 */
function buildCompositeXPiece(
  mainMat: THREE.MeshStandardMaterial,
  collarMat: THREE.MeshStandardMaterial,
  baseMat: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();

  // 1. Base Plinth (grounded at y=0)
  const plinthGeo = new THREE.CylinderGeometry(0.46, 0.5, 0.08, 32);
  const plinth = new THREE.Mesh(plinthGeo, baseMat);
  plinth.position.y = 0.04;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2 & 3. Two intersecting beveled diagonal arms
  const barShape = createRoundedRectShape(0.86, 0.18, 0.06);
  const barGeo = new THREE.ExtrudeGeometry(barShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 3,
  });
  barGeo.center();

  const armA = new THREE.Mesh(barGeo, mainMat);
  armA.rotation.x = -Math.PI / 2;
  armA.rotation.z = Math.PI / 4;
  armA.position.y = 0.17;
  armA.castShadow = true;
  armA.receiveShadow = true;
  group.add(armA);

  const armB = new THREE.Mesh(barGeo, mainMat);
  armB.rotation.x = -Math.PI / 2;
  armB.rotation.z = -Math.PI / 4;
  armB.position.y = 0.17;
  armB.castShadow = true;
  armB.receiveShadow = true;
  group.add(armB);

  // 4. Center metallic collar stud
  const collarGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.07, 24);
  const collar = new THREE.Mesh(collarGeo, collarMat);
  collar.position.y = 0.27;
  collar.castShadow = true;
  group.add(collar);

  return group;
}

/**
 * Composite 4-part 3D O piece: beveled circular base plinth, primary outer torus ring,
 * secondary inner accent torus, and recessed center medallion.
 */
function buildCompositeOPiece(
  mainMat: THREE.MeshStandardMaterial,
  innerMat: THREE.MeshStandardMaterial,
  baseMat: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();

  // 1. Base Plinth (grounded at y=0)
  const plinthGeo = new THREE.CylinderGeometry(0.46, 0.5, 0.08, 32);
  const plinth = new THREE.Mesh(plinthGeo, baseMat);
  plinth.position.y = 0.04;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Primary sculpted outer torus
  const outerGeo = new THREE.TorusGeometry(0.32, 0.105, 20, 40);
  const outerRing = new THREE.Mesh(outerGeo, mainMat);
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = 0.18;
  outerRing.castShadow = true;
  outerRing.receiveShadow = true;
  group.add(outerRing);

  // 3. Secondary inner chamfer ring
  const innerGeo = new THREE.TorusGeometry(0.22, 0.032, 14, 36);
  const innerRing = new THREE.Mesh(innerGeo, innerMat);
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = 0.14;
  innerRing.castShadow = true;
  group.add(innerRing);

  // 4. Center medallion disc
  const discGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.03, 24);
  const disc = new THREE.Mesh(discGeo, innerMat);
  disc.position.y = 0.095;
  disc.receiveShadow = true;
  group.add(disc);

  return group;
}

// Reusable math objects outside render loop (zero GC)
const _pointerNdc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _targetCamPos = new THREE.Vector3();
const _targetCamLook = new THREE.Vector3();
const _tmpColor = new THREE.Color();

export function GameBoard3D({
  board,
  winningLine,
  lastMoveCell,
  canPlay,
  mySymbol,
  isPreviewing,
  winner,
  theme,
  cameraPreset,
  cameraPresetNonce,
  onCellClick,
  busy,
}: GameBoard3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglLost, setWebglLost] = useState(false);

  // Mutable ref holding latest React props for the WebGL loop and pointer handlers
  const propsRef = useRef({
    board,
    winningLine,
    lastMoveCell,
    canPlay,
    mySymbol,
    isPreviewing,
    winner,
    theme,
    onCellClick,
    busy,
  });
  propsRef.current = {
    board,
    winningLine,
    lastMoveCell,
    canPlay,
    mySymbol,
    isPreviewing,
    winner,
    theme,
    onCellClick,
    busy,
  };

  const cameraRequestRef = useRef<{ preset: CameraPreset; nonce: number; active: boolean }>({
    preset: cameraPreset,
    nonce: cameraPresetNonce,
    active: false,
  });

  useEffect(() => {
    if (cameraPresetNonce > 0) {
      cameraRequestRef.current = {
        preset: cameraPreset,
        nonce: cameraPresetNonce,
        active: true,
      };
    }
  }, [cameraPreset, cameraPresetNonce]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL guard
    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initPalette = THEME_PALETTES[propsRef.current.theme];
    scene.background = new THREE.Color(initPalette.bg);
    scene.fog = new THREE.Fog(initPalette.fog, 11, 24);

    // Studio environment reflection (mandatory on every device)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    camera.position.set(...CAMERA_PRESETS.iso.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4.2;
    controls.maxDistance = 11.5;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI / 2.2;
    controls.enablePan = false;
    controls.target.set(...CAMERA_PRESETS.iso.target);
    controls.update();

    controls.addEventListener('start', () => {
      cameraRequestRef.current.active = false;
    });

    // 3-Point Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(
      initPalette.hemiSky,
      initPalette.hemiGround,
      initPalette.hemiIntensity
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, initPalette.keyIntensity);
    keyLight.position.set(4.5, 8.5, 5.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    const d = 5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.75);
    rimLight.position.set(-5.0, 4.5, -5.5);
    scene.add(rimLight);

    // Contact shadow plane under the board plinth
    const shadowTex = createContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(7.6, 7.6),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.27;
    scene.add(shadowPlane);

    // -------------------------------------------------------------------------
    // Composite Tabletop Board Plinth
    // -------------------------------------------------------------------------
    const boardGroup = new THREE.Group();
    scene.add(boardGroup);

    const plinthMat = new THREE.MeshStandardMaterial({
      color: initPalette.plinthOuter,
      roughness: 0.45,
      metalness: 0.25,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: initPalette.plinthTrim,
      roughness: 0.28,
      metalness: 0.75,
    });
    const gridMat = new THREE.MeshStandardMaterial({
      color: initPalette.gridBar,
      roughness: 0.35,
      metalness: 0.55,
    });

    // Main beveled plinth deck
    const deckShape = createRoundedRectShape(4.9, 4.9, 0.28);
    const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 3,
    });
    deckGeo.rotateX(Math.PI / 2);
    const deckMesh = new THREE.Mesh(deckGeo, plinthMat);
    deckMesh.position.y = -0.02;
    deckMesh.receiveShadow = true;
    deckMesh.castShadow = true;
    boardGroup.add(deckMesh);

    // Perimeter metallic trim bezel
    const bezelShape = createRoundedRectShape(5.06, 5.06, 0.34);
    const innerHole = createRoundedRectShape(4.74, 4.74, 0.24);
    bezelShape.holes.push(innerHole);
    const bezelGeo = new THREE.ExtrudeGeometry(bezelShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    bezelGeo.rotateX(Math.PI / 2);
    const bezelMesh = new THREE.Mesh(bezelGeo, trimMat);
    bezelMesh.position.y = 0.02;
    bezelMesh.receiveShadow = true;
    boardGroup.add(bezelMesh);

    // 4 Corner Anchor Studs
    const studGeo = new THREE.CylinderGeometry(0.06, 0.075, 0.05, 16);
    for (const [sx, sz] of [
      [-2.24, -2.24],
      [2.24, -2.24],
      [-2.24, 2.24],
      [2.24, 2.24],
    ]) {
      const stud = new THREE.Mesh(studGeo, trimMat);
      stud.position.set(sx, 0.04, sz);
      stud.castShadow = true;
      boardGroup.add(stud);
    }

    // 4 Raised Grid Dividers separating the 3x3 cells
    const vBarGeo = new THREE.BoxGeometry(0.055, 0.04, 4.35);
    const hBarGeo = new THREE.BoxGeometry(4.35, 0.04, 0.055);
    for (const offset of [-CELL_SPACING / 2, CELL_SPACING / 2]) {
      const vBar = new THREE.Mesh(vBarGeo, gridMat);
      vBar.position.set(offset, 0.02, 0);
      vBar.receiveShadow = true;
      boardGroup.add(vBar);

      const hBar = new THREE.Mesh(hBarGeo, gridMat);
      hBar.position.set(0, 0.02, offset);
      hBar.receiveShadow = true;
      boardGroup.add(hBar);
    }

    // -------------------------------------------------------------------------
    // 9 Interactive Tile Sockets & Coordinate Decals
    // -------------------------------------------------------------------------
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const tileShape = createRoundedRectShape(1.28, 1.28, 0.14);
    const tileGeo = new THREE.ExtrudeGeometry(tileShape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    tileGeo.rotateX(Math.PI / 2);

    const labelGeo = new THREE.PlaneGeometry(1.16, 1.16);
    const tileMeshes: THREE.Mesh[] = [];
    const tileMats: THREE.MeshStandardMaterial[] = [];
    const labelMats: THREE.MeshBasicMaterial[] = [];
    const labelTextures: THREE.CanvasTexture[] = [];
    const tileTargetY = new Array<number>(9).fill(0.05);

    for (let i = 0; i < 9; i++) {
      const [wx, wz] = cellToWorld(i);
      const tMat = new THREE.MeshStandardMaterial({
        color: initPalette.tileBase,
        roughness: 0.52,
        metalness: 0.08,
      });
      tileMats.push(tMat);

      const tileMesh = new THREE.Mesh(tileGeo, tMat);
      tileMesh.position.set(wx, 0.05, wz);
      tileMesh.receiveShadow = true;
      tileMesh.castShadow = true;
      tileMesh.userData.cellIndex = i;
      tileMesh.layers.enable(1);
      boardGroup.add(tileMesh);
      tileMeshes.push(tileMesh);

      const coordTex = createCoordinateTexture(CELL_COORDS[i], initPalette.coordText);
      coordTex.anisotropy = maxAniso;
      labelTextures.push(coordTex);

      const lMat = new THREE.MeshBasicMaterial({
        map: coordTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      labelMats.push(lMat);

      const labelMesh = new THREE.Mesh(labelGeo, lMat);
      labelMesh.rotation.x = -Math.PI / 2;
      labelMesh.position.set(0, 0.022, 0);
      tileMesh.add(labelMesh);
    }

    // -------------------------------------------------------------------------
    // Shared Piece Materials & Piece Pool (9 X + 9 O + 2 Hover Ghosts)
    // -------------------------------------------------------------------------
    const xMat = new THREE.MeshStandardMaterial({
      color: initPalette.xColor,
      emissive: initPalette.xEmissive,
      emissiveIntensity: initPalette.xEmissiveIntensity,
      roughness: 0.25,
      metalness: 0.45,
    });
    const xCollarMat = new THREE.MeshStandardMaterial({
      color: initPalette.xCollar,
      roughness: 0.2,
      metalness: 0.85,
    });
    const oMat = new THREE.MeshStandardMaterial({
      color: initPalette.oColor,
      emissive: initPalette.oEmissive,
      emissiveIntensity: initPalette.oEmissiveIntensity,
      roughness: 0.25,
      metalness: 0.45,
    });
    const oInnerMat = new THREE.MeshStandardMaterial({
      color: initPalette.oInner,
      roughness: 0.22,
      metalness: 0.82,
    });
    const pieceBaseMat = new THREE.MeshStandardMaterial({
      color: initPalette.pieceBase,
      roughness: 0.65,
      metalness: 0.12,
    });

    interface SlotPieceState {
      mark: SymbolMark | null;
      xGroup: THREE.Group;
      oGroup: THREE.Group;
      y: number;
      scale: number;
    }

    const slotPieces: SlotPieceState[] = [];
    for (let i = 0; i < 9; i++) {
      const [wx, wz] = cellToWorld(i);
      const xGroup = buildCompositeXPiece(xMat, xCollarMat, pieceBaseMat);
      xGroup.position.set(wx, 1.8, wz);
      xGroup.visible = false;
      boardGroup.add(xGroup);

      const oGroup = buildCompositeOPiece(oMat, oInnerMat, pieceBaseMat);
      oGroup.position.set(wx, 1.8, wz);
      oGroup.visible = false;
      boardGroup.add(oGroup);

      slotPieces.push({ mark: null, xGroup, oGroup, y: 1.8, scale: 0.8 });
    }

    // Hover Ghost Pieces
    const ghostXMat = new THREE.MeshStandardMaterial({
      color: initPalette.xColor,
      transparent: true,
      opacity: 0.35,
      roughness: 0.4,
    });
    const ghostOMat = new THREE.MeshStandardMaterial({
      color: initPalette.oColor,
      transparent: true,
      opacity: 0.35,
      roughness: 0.4,
    });
    const ghostBaseMat = new THREE.MeshStandardMaterial({
      color: initPalette.pieceBase,
      transparent: true,
      opacity: 0.25,
      roughness: 0.6,
    });

    const ghostX = buildCompositeXPiece(ghostXMat, ghostXMat, ghostBaseMat);
    ghostX.visible = false;
    boardGroup.add(ghostX);

    const ghostO = buildCompositeOPiece(ghostOMat, ghostOMat, ghostBaseMat);
    ghostO.visible = false;
    boardGroup.add(ghostO);

    // Winning 3D Beam
    const winBeamMat = new THREE.MeshStandardMaterial({
      color: initPalette.winBeamX,
      emissive: initPalette.winBeamX,
      emissiveIntensity: 0.7,
      roughness: 0.2,
      metalness: 0.6,
    });
    const winBeamGeo = new THREE.CylinderGeometry(0.055, 0.055, 1, 20);
    const winBeam = new THREE.Mesh(winBeamGeo, winBeamMat);
    winBeam.visible = false;
    boardGroup.add(winBeam);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // -------------------------------------------------------------------------
    // Raycasting & Pointer Handlers (Click vs Orbit Drag Distinction)
    // -------------------------------------------------------------------------
    let hoveredCell: number | null = null;
    let lastRaycastMs = 0;
    let pointerDownPos: { x: number; y: number } | null = null;

    const updateRaycast = (clientX: number, clientY: number): number | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.layers.set(1);
      _raycaster.setFromCamera(_pointerNdc, camera);
      const hits = _raycaster.intersectObjects(tileMeshes, false);
      if (hits.length > 0 && typeof hits[0].object.userData.cellIndex === 'number') {
        return hits[0].object.userData.cellIndex as number;
      }
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastRaycastMs < 32) return;
      lastRaycastMs = now;
      hoveredCell = updateRaycast(e.clientX, e.clientY);
      const { canPlay: cp, isPreviewing: prev, board: b, winner: w, busy: isBusy } = propsRef.current;
      const playable =
        hoveredCell !== null && cp && !prev && !isBusy && w === 'NONE' && b[hoveredCell] === null;
      renderer.domElement.style.cursor = playable ? 'pointer' : 'grab';
    };

    const onPointerLeave = () => {
      hoveredCell = null;
      renderer.domElement.style.cursor = 'grab';
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointerDownPos) return;
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      pointerDownPos = null;
      if (Math.hypot(dx, dy) > 7) return; // User was orbiting the camera

      const hitCell = updateRaycast(e.clientX, e.clientY);
      if (hitCell === null) return;
      const { canPlay: cp, isPreviewing: prev, board: b, winner: w, busy: isBusy, onCellClick: clickCb } =
        propsRef.current;
      if (cp && !prev && !isBusy && w === 'NONE' && b[hitCell] === null) {
        clickCb(hitCell);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => {
      setWebglLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // ResizeObserver for responsive container fit (deferred to rAF to avoid ResizeObserver loop warning)
    let resizeRafId = 0;
    const resizeObserver = new ResizeObserver(() => {
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        if (!container || disposed) return;
        const w = Math.max(container.clientWidth, 320);
        const h = Math.max(container.clientHeight, 360);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
    });
    resizeObserver.observe(container);

    // -------------------------------------------------------------------------
    // Main Clock Loop with Theme Sync, Damping & Software-WebGL Pacing
    // -------------------------------------------------------------------------
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let appliedTheme: BoardTheme = propsRef.current.theme;

    const applyThemePalette = (nextTheme: BoardTheme) => {
      const p = THEME_PALETTES[nextTheme];
      (scene.background as THREE.Color).setHex(p.bg);
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.setHex(p.fog);
      }
      plinthMat.color.setHex(p.plinthOuter);
      trimMat.color.setHex(p.plinthTrim);
      gridMat.color.setHex(p.gridBar);
      xMat.color.setHex(p.xColor);
      xMat.emissive.setHex(p.xEmissive);
      xMat.emissiveIntensity = p.xEmissiveIntensity;
      xCollarMat.color.setHex(p.xCollar);
      oMat.color.setHex(p.oColor);
      oMat.emissive.setHex(p.oEmissive);
      oMat.emissiveIntensity = p.oEmissiveIntensity;
      oInnerMat.color.setHex(p.oInner);
      pieceBaseMat.color.setHex(p.pieceBase);
      ghostXMat.color.setHex(p.xColor);
      ghostOMat.color.setHex(p.oColor);
      ghostBaseMat.color.setHex(p.pieceBase);
      keyLight.intensity = p.keyIntensity;
      hemiLight.color.setHex(p.hemiSky);
      hemiLight.groundColor.setHex(p.hemiGround);
      hemiLight.intensity = p.hemiIntensity;

      for (let i = 0; i < 9; i++) {
        const nextTex = createCoordinateTexture(CELL_COORDS[i], p.coordText);
        nextTex.anisotropy = maxAniso;
        labelTextures[i].dispose();
        labelTextures[i] = nextTex;
        labelMats[i].map = nextTex;
        labelMats[i].needsUpdate = true;
      }
    };

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const {
        board: curBoard,
        winningLine: curWinLine,
        lastMoveCell: curLast,
        canPlay: curCanPlay,
        mySymbol: curSymbol,
        isPreviewing: curPrev,
        winner: curWinner,
        theme: curTheme,
        busy: curBusy,
      } = propsRef.current;

      // Sync theme palette if switched
      if (curTheme !== appliedTheme) {
        appliedTheme = curTheme;
        applyThemePalette(curTheme);
      }
      const pal = THEME_PALETTES[appliedTheme];

      // Smooth camera preset transition
      if (cameraRequestRef.current.active) {
        const presetCfg = CAMERA_PRESETS[cameraRequestRef.current.preset];
        _targetCamPos.set(...presetCfg.pos);
        _targetCamLook.set(...presetCfg.target);

        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 7, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 7, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 7, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetCamLook.x, 7, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetCamLook.y, 7, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetCamLook.z, 7, delta);

        if (camera.position.distanceTo(_targetCamPos) < 0.03) {
          camera.position.copy(_targetCamPos);
          controls.target.copy(_targetCamLook);
          cameraRequestRef.current.active = false;
        }
      }
      controls.update();

      // Update 9 tiles & placed pieces
      for (let i = 0; i < 9; i++) {
        const cellVal = curBoard[i];
        const isWin = curWinLine?.includes(i) ?? false;
        const isHover = hoveredCell === i && curCanPlay && !curPrev && !curBusy && cellVal === null && curWinner === 'NONE';
        const isLast = curLast === i;

        const targetColor = isWin
          ? cellVal === 'X'
            ? pal.tileWinX
            : pal.tileWinO
          : isHover
            ? pal.tileHover
            : isLast
              ? pal.tileLast
              : pal.tileBase;

        _tmpColor.setHex(targetColor);
        tileMats[i].color.lerp(_tmpColor, 1 - Math.exp(-12 * delta));

        tileTargetY[i] = isWin ? 0.14 : isHover ? 0.085 : 0.05;
        tileMeshes[i].position.y = THREE.MathUtils.damp(
          tileMeshes[i].position.y,
          tileTargetY[i],
          14,
          delta
        );

        const slot = slotPieces[i];
        if (cellVal !== slot.mark) {
          slot.mark = cellVal;
          if (cellVal !== null) {
            slot.y = 1.45;
            slot.scale = 0.72;
          }
        }

        const seatY = tileMeshes[i].position.y + 0.035;
        if (slot.mark === 'X') {
          slot.xGroup.visible = true;
          slot.oGroup.visible = false;
          slot.y = THREE.MathUtils.damp(slot.y, seatY, 15, delta);
          slot.scale = THREE.MathUtils.damp(slot.scale, 1, 14, delta);
          slot.xGroup.position.y = slot.y;
          slot.xGroup.scale.setScalar(slot.scale);
        } else if (slot.mark === 'O') {
          slot.xGroup.visible = false;
          slot.oGroup.visible = true;
          slot.y = THREE.MathUtils.damp(slot.y, seatY, 15, delta);
          slot.scale = THREE.MathUtils.damp(slot.scale, 1, 14, delta);
          slot.oGroup.position.y = slot.y;
          slot.oGroup.scale.setScalar(slot.scale);
        } else {
          slot.xGroup.visible = false;
          slot.oGroup.visible = false;
        }
      }

      // Hover Ghost Preview
      const showGhost =
        hoveredCell !== null &&
        curCanPlay &&
        !curPrev &&
        !curBusy &&
        curWinner === 'NONE' &&
        curBoard[hoveredCell] === null &&
        curSymbol !== null;

      if (showGhost && hoveredCell !== null) {
        const [gx, gz] = cellToWorld(hoveredCell);
        const floatY = 0.16 + Math.sin(elapsed * 4.5) * 0.03;
        if (curSymbol === 'X') {
          ghostX.visible = true;
          ghostO.visible = false;
          ghostX.position.set(gx, floatY, gz);
        } else {
          ghostX.visible = false;
          ghostO.visible = true;
          ghostO.position.set(gx, floatY, gz);
        }
      } else {
        ghostX.visible = false;
        ghostO.visible = false;
      }

      // Winning 3D Laser / Bar
      if (curWinLine && curWinLine.length === 3 && (curWinner === 'X' || curWinner === 'O')) {
        const [ax, az] = cellToWorld(curWinLine[0]);
        const [cx, cz] = cellToWorld(curWinLine[2]);
        const mx = (ax + cx) / 2;
        const mz = (az + cz) / 2;
        const len = Math.hypot(cx - ax, cz - az) + 0.72;
        const angle = Math.atan2(cx - ax, cz - az);

        winBeam.visible = true;
        winBeam.position.set(mx, 0.44, mz);
        winBeam.rotation.set(Math.PI / 2, 0, -angle);
        winBeam.scale.set(1, len, 1);

        const beamHex = curWinner === 'X' ? pal.winBeamX : pal.winBeamO;
        winBeamMat.color.setHex(beamHex);
        winBeamMat.emissive.setHex(beamHex);
      } else {
        winBeam.visible = false;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      tick();
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      cancelAnimationFrame(resizeRafId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      labelTextures.forEach((t) => t.dispose());
      shadowTex.dispose();
      envTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglLost) {
    return (
      <div className="w-full h-full min-h-[420px] bg-slate-100 rounded-2xl flex flex-col items-center justify-center p-6 text-center">
        <p className="text-sm font-semibold text-slate-900">3D WebGL context interrupted</p>
        <p className="mt-1 text-xs text-slate-600">
          Restoring the 3D tabletop renderer...
        </p>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-label="Interactive 3D Tic-Tac-Toe tabletop board"
      className="w-full h-full min-h-[460px] sm:min-h-[540px]"
    />
  );
}

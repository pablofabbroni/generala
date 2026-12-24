"use client";

import * as React from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import * as CANNON from "cannon-es";
import type { DiceState } from "@/types/game";
import { useSound } from "@/hooks/useSound";

interface Dice3DTableProps {
    dice: DiceState[];
    lockOrder: number[];
    rollsLeft: number;
    rollRequestId: number;
    canInteract: boolean;
    onToggleLock: (index: number) => void;
    onRollStart: () => void;
    onRollComplete: (values: number[]) => void;
}

const DIE_SIZE = 0.96;
const HALF = DIE_SIZE / 2;

// 5 casilleros secuenciales en el riel superior de madera y bronce (izquierda a derecha)
const RACK_SLOTS: [number, number, number][] = [
    [-3.0, 0.78, -2.85],
    [-1.5, 0.78, -2.85],
    [0.0, 0.78, -2.85],
    [1.5, 0.78, -2.85],
    [3.0, 0.78, -2.85],
];

// Posiciones iniciales ordenadas sobre el paño verde antes del primer tiro
const REST_POSITIONS: [number, number, number][] = [
    [-2.5, HALF, 0.55],
    [-1.25, HALF, 0.25],
    [0.0, HALF, 0.65],
    [1.25, HALF, 0.25],
    [2.5, HALF, 0.55],
];

// Mapeo real de dado (caras opuestas suman 7: 1↔6, 2↔5, 3↔4)
const FACE_NORMALS: { value: number; normal: THREE.Vector3 }[] = [
    { value: 1, normal: new THREE.Vector3(0, 1, 0) },
    { value: 6, normal: new THREE.Vector3(0, -1, 0) },
    { value: 2, normal: new THREE.Vector3(1, 0, 0) },
    { value: 5, normal: new THREE.Vector3(-1, 0, 0) },
    { value: 3, normal: new THREE.Vector3(0, 0, 1) },
    { value: 4, normal: new THREE.Vector3(0, 0, -1) },
];

function getUprightQuaternion(value: number): THREE.Quaternion {
    const q = new THREE.Quaternion();
    switch (value) {
        case 1:
            return q.setFromEuler(new THREE.Euler(0, 0, 0));
        case 6:
            return q.setFromEuler(new THREE.Euler(Math.PI, 0, 0));
        case 2:
            return q.setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
        case 5:
            return q.setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2));
        case 3:
            return q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
        case 4:
            return q.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
        default:
            return q;
    }
}

function readTopFace(quaternion: THREE.Quaternion): { value: number; maxDot: number } {
    let bestValue = 1;
    let maxDot = -Infinity;
    const rotated = new THREE.Vector3();

    for (const face of FACE_NORMALS) {
        rotated.copy(face.normal).applyQuaternion(quaternion);
        if (rotated.y > maxDot) {
            maxDot = rotated.y;
            bestValue = face.value;
        }
    }
    return { value: bestValue, maxDot };
}

const PIP_COORDS: Record<number, [number, number][]> = {
    1: [[0.5, 0.5]],
    2: [[0.25, 0.25], [0.75, 0.75]],
    3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
    4: [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]],
    5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
    6: [[0.25, 0.2], [0.75, 0.2], [0.25, 0.5], [0.75, 0.5], [0.25, 0.8], [0.75, 0.8]],
};

function createFaceTextures(faceValue: number): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
    const size = 256;

    // Color map (transparente excepto los puntos cóncavos)
    const colorCanvas = document.createElement("canvas");
    colorCanvas.width = size;
    colorCanvas.height = size;
    const ctx = colorCanvas.getContext("2d")!;
    ctx.clearRect(0, 0, size, size);

    // Bump map (profundidad real de cavidad para respuesta de luz)
    const bumpCanvas = document.createElement("canvas");
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext("2d")!;
    bctx.fillStyle = "#ffffff";
    bctx.fillRect(0, 0, size, size);

    const pips = PIP_COORDS[faceValue] || PIP_COORDS[1];
    const isOne = faceValue === 1;
    const radius = isOne ? size * 0.14 : size * 0.105;

    for (const [nx, ny] of pips) {
        const cx = nx * size;
        const cy = ny * size;

        // Anillo sutil exterior (bisel del orificio en el marfil)
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 3, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0, 0, 0, 0.14)";
        ctx.fill();

        // Gradiente de cavidad del punto
        const grad = ctx.createRadialGradient(
            cx - radius * 0.22,
            cy - radius * 0.22,
            radius * 0.1,
            cx,
            cy,
            radius
        );
        if (isOne) {
            grad.addColorStop(0, "#dc2626");
            grad.addColorStop(0.55, "#991b1b");
            grad.addColorStop(1, "#450a0a");
        } else {
            grad.addColorStop(0, "#3f3f46");
            grad.addColorStop(0.55, "#18181b");
            grad.addColorStop(1, "#050507");
        }
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        // Bump map (negro al centro = más hundido)
        const bgrad = bctx.createRadialGradient(cx, cy, radius * 0.15, cx, cy, radius + 4);
        bgrad.addColorStop(0, "#101010");
        bgrad.addColorStop(0.75, "#404040");
        bgrad.addColorStop(1, "#ffffff");
        bctx.beginPath();
        bctx.arc(cx, cy, radius + 4, 0, Math.PI * 2);
        bctx.fillStyle = bgrad;
        bctx.fill();
    }

    const map = new THREE.CanvasTexture(colorCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;

    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.anisotropy = 4;

    return { map, bumpMap };
}

function createFeltTexture(): THREE.CanvasTexture {
    const w = 1024;
    const h = 768;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;

    // Paño verde esmeralda casino con iluminación radial cálida
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.58, 60, w * 0.5, h * 0.55, w * 0.62);
    grad.addColorStop(0, "#0e6b50");
    grad.addColorStop(0.55, "#084c38");
    grad.addColorStop(1, "#03261c");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Textura fina de paño tejido (procedural local)
    ctx.fillStyle = "rgba(255,255,255,0.02)";
    for (let i = 0; i < 6500; i++) {
        const x = (i * 197) % w;
        const y = (i * 313) % h;
        ctx.fillRect(x, y, 2, 2);
    }
    ctx.fillStyle = "rgba(0,0,0,0.04)";
    for (let i = 0; i < 5500; i++) {
        const x = (i * 263 + 17) % w;
        const y = (i * 149 + 31) % h;
        ctx.fillRect(x, y, 2, 2);
    }

    // Filetes dorados de mesa de casino en la zona de lanzamiento
    ctx.strokeStyle = "rgba(245, 180, 50, 0.24)";
    ctx.lineWidth = 4;
    ctx.strokeRect(56, 224, w - 112, h - 278);

    ctx.strokeStyle = "rgba(245, 180, 50, 0.12)";
    ctx.lineWidth = 2;
    ctx.strokeRect(70, 238, w - 140, h - 306);

    // Marca de agua central
    ctx.save();
    ctx.fillStyle = "rgba(251, 191, 36, 0.085)";
    ctx.font = "italic 900 72px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("GENERALA", w / 2, h * 0.62);
    ctx.font = "800 22px system-ui, -apple-system, sans-serif";
    ctx.fillText("CASINO CLUB", w / 2, h * 0.62 + 54);
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

export function Dice3DTable({
    dice,
    lockOrder,
    rollsLeft,
    rollRequestId,
    canInteract,
    onToggleLock,
    onRollStart,
    onRollComplete,
}: Dice3DTableProps) {
        const containerRef = React.useRef<HTMLDivElement>(null);
        const { playSound } = useSound();

        // Refs para que el loop 60fps lea siempre el último estado sin re-crear la escena WebGL
        const propsRef = React.useRef({
            dice,
            lockOrder,
            rollsLeft,
            canInteract,
            onToggleLock,
            onRollStart,
            onRollComplete,
            playSound,
        });
        propsRef.current = {
            dice,
            lockOrder,
            rollsLeft,
            canInteract,
            onToggleLock,
            onRollStart,
            onRollComplete,
            playSound,
        };

        const launchRollRef = React.useRef<(() => void) | null>(null);
        const resetToRestRef = React.useRef<(() => void) | null>(null);
        const lastHandledRollRef = React.useRef(rollRequestId);

        // Disparar tirada física 3D cuando cambia rollRequestId (sin depender de ref forwarding en next/dynamic)
        React.useEffect(() => {
            if (rollRequestId > 0 && rollRequestId !== lastHandledRollRef.current) {
                lastHandledRollRef.current = rollRequestId;
                launchRollRef.current?.();
            }
        }, [rollRequestId]);

        // Cuando inicia un turno nuevo (rollsLeft vuelve a 3), devolver los dados a posición de reposo
        const prevRollsLeftRef = React.useRef(rollsLeft);
        React.useEffect(() => {
            if (rollsLeft === 3 && prevRollsLeftRef.current !== 3) {
                resetToRestRef.current?.();
            }
            prevRollsLeftRef.current = rollsLeft;
        }, [rollsLeft]);

        React.useEffect(() => {
            const container = containerRef.current;
            if (!container) return;

            // 1. Escena, Renderer y Estudio PBR local (cero descargas externas)
            const scene = new THREE.Scene();

            const renderer = new THREE.WebGLRenderer({
                antialias: true,
                alpha: true,
                powerPreference: "high-performance",
            });
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            renderer.shadowMap.enabled = true;
            renderer.shadowMap.type = THREE.PCFSoftShadowMap;
            renderer.toneMapping = THREE.ACESFilmicToneMapping;
            renderer.toneMappingExposure = 1.08;
            renderer.domElement.style.width = "100%";
            renderer.domElement.style.height = "100%";
            renderer.domElement.style.display = "block";
            container.appendChild(renderer.domElement);

            const pmrem = new THREE.PMREMGenerator(renderer);
            const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
            scene.environment = envRT.texture;
            scene.environmentIntensity = 0.55;

            // 2. Cámara con encuadre matemático exacto por bounding box (funciona en cualquier PC y móvil)
            const camera = new THREE.PerspectiveCamera(40, 4 / 3, 0.1, 80);
            const tableTarget = new THREE.Vector3(0, 0.08, -0.05);
            const tableCorners = [
                new THREE.Vector3(-5.55, 0, -4.22),
                new THREE.Vector3(5.55, 0, -4.22),
                new THREE.Vector3(-5.55, 0, 4.12),
                new THREE.Vector3(5.55, 0, 4.12),
                new THREE.Vector3(-5.55, 1.35, -4.22),
                new THREE.Vector3(5.55, 1.35, -4.22),
                new THREE.Vector3(-5.55, 1.35, 4.12),
                new THREE.Vector3(5.55, 1.35, 4.12),
            ];
            const projectedCorner = new THREE.Vector3();

            const updateCameraLayout = (width: number, height: number) => {
                const safeW = Math.max(1, width);
                const safeH = Math.max(1, height);
                renderer.setSize(safeW, safeH, false);
                const aspect = safeW / safeH;
                camera.aspect = aspect;
                camera.updateProjectionMatrix();

                // Ángulo ligeramente más vertical en pantallas angostas para facilitar el toque con el dedo
                const pitchDeg = aspect < 1.2 ? 62 : 57;
                const pitchRad = THREE.MathUtils.degToRad(pitchDeg);
                const dirY = Math.sin(pitchRad);
                const dirZ = Math.cos(pitchRad);

                // Búsqueda binaria exacta para que las 8 esquinas de la mesa llenen el 96% del viewport sin recortes
                let lo = 6.0;
                let hi = 28.0;
                for (let iter = 0; iter < 16; iter++) {
                    const mid = (lo + hi) * 0.5;
                    camera.position.set(0, tableTarget.y + dirY * mid, tableTarget.z + dirZ * mid);
                    camera.lookAt(tableTarget);
                    camera.updateMatrixWorld(true);

                    let maxExtent = 0;
                    for (const c of tableCorners) {
                        projectedCorner.copy(c).project(camera);
                        maxExtent = Math.max(maxExtent, Math.abs(projectedCorner.x), Math.abs(projectedCorner.y));
                    }

                    if (maxExtent > 0.96) {
                        lo = mid;
                    } else {
                        hi = mid;
                    }
                }

                camera.position.set(0, tableTarget.y + dirY * hi, tableTarget.z + dirZ * hi);
                camera.lookAt(tableTarget);
                camera.updateMatrixWorld(true);
            };

            updateCameraLayout(container.clientWidth, container.clientHeight);

            // 3. Iluminación de mesa de casino (lámpara cálida cenital + rebote esmeralda)
            const hemiLight = new THREE.HemisphereLight(0xfff7e6, 0x064e3b, 0.72);
            scene.add(hemiLight);

            const dirLight = new THREE.DirectionalLight(0xfff5e0, 1.85);
            dirLight.position.set(3.5, 13, 4.5);
            dirLight.castShadow = true;
            dirLight.shadow.mapSize.width = 1024;
            dirLight.shadow.mapSize.height = 1024;
            dirLight.shadow.camera.near = 2;
            dirLight.shadow.camera.far = 26;
            dirLight.shadow.camera.left = -6.5;
            dirLight.shadow.camera.right = 6.5;
            dirLight.shadow.camera.top = 5.5;
            dirLight.shadow.camera.bottom = -5.5;
            dirLight.shadow.bias = -0.0005;
            scene.add(dirLight);

            const rimLight = new THREE.PointLight(0xf59e0b, 12, 18);
            rimLight.position.set(-4.5, 4.2, -3.5);
            scene.add(rimLight);

            // Superficie oscura exterior alrededor de la mesa para evitar bordes vacíos en cualquier aspecto
            const surroundGeo = new THREE.PlaneGeometry(40, 40);
            const surroundMat = new THREE.MeshStandardMaterial({
                color: 0x0b0705,
                roughness: 0.85,
                metalness: 0.05,
            });
            const surroundMesh = new THREE.Mesh(surroundGeo, surroundMat);
            surroundMesh.rotation.x = -Math.PI / 2;
            surroundMesh.position.y = -0.02;
            scene.add(surroundMesh);

            // 4. Mesa de Casino 3D (Paño + Paredes de Caoba + Riel Superior de Bronce con 5 Casilleros)
            const feltTex = createFeltTexture();
            const floorGeo = new THREE.PlaneGeometry(10.2, 7.6);
            const floorMat = new THREE.MeshStandardMaterial({
                map: feltTex,
                roughness: 0.92,
                metalness: 0.0,
            });
            const floorMesh = new THREE.Mesh(floorGeo, floorMat);
            floorMesh.rotation.x = -Math.PI / 2;
            floorMesh.receiveShadow = true;
            scene.add(floorMesh);

            const woodMat = new THREE.MeshStandardMaterial({
                color: 0x2c160b,
                roughness: 0.36,
                metalness: 0.08,
            });
            const brassMat = new THREE.MeshStandardMaterial({
                color: 0xd99b26,
                roughness: 0.28,
                metalness: 0.82,
            });

            // Marcos de madera perimetrales
            const addRail = (w: number, h: number, d: number, x: number, y: number, z: number) => {
                const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat);
                m.position.set(x, y, z);
                m.castShadow = true;
                m.receiveShadow = true;
                scene.add(m);
            };
            addRail(11.0, 0.72, 0.48, 0, 0.36, -3.95); // Fondo
            addRail(11.0, 0.52, 0.48, 0, 0.26, 3.85);  // Frente
            addRail(0.48, 0.62, 8.2, -5.25, 0.31, -0.05); // Izquierda
            addRail(0.48, 0.62, 8.2, 5.25, 0.31, -0.05);  // Derecha

            // Riel elevado de "Dados Guardados" en la cabecera de la mesa
            const rackMesh = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.28, 1.48), woodMat);
            rackMesh.position.set(0, 0.14, -2.85);
            rackMesh.receiveShadow = true;
            rackMesh.castShadow = true;
            scene.add(rackMesh);

            // Filete metálico dorado frontal del riel
            const brassTrim = new THREE.Mesh(new THREE.BoxGeometry(8.62, 0.06, 0.08), brassMat);
            brassTrim.position.set(0, 0.27, -2.11);
            scene.add(brassTrim);

            // 5 casilleros circulares con aro de bronce en el riel (se iluminan al ocuparse)
            const slotRingMaterials: THREE.MeshStandardMaterial[] = [];
            const slotPadGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.03, 32);
            const slotPadMat = new THREE.MeshStandardMaterial({
                color: 0x110905,
                roughness: 0.85,
                metalness: 0.05,
            });
            const slotRingGeo = new THREE.RingGeometry(0.54, 0.61, 36);

            for (let s = 0; s < 5; s++) {
                const [sx, , sz] = RACK_SLOTS[s];
                const pad = new THREE.Mesh(slotPadGeo, slotPadMat);
                pad.position.set(sx, 0.285, sz);
                pad.receiveShadow = true;
                scene.add(pad);

                const ringMat = new THREE.MeshStandardMaterial({
                    color: 0x92641e,
                    emissive: 0x000000,
                    roughness: 0.35,
                    metalness: 0.78,
                    side: THREE.DoubleSide,
                });
                slotRingMaterials.push(ringMat);

                const ring = new THREE.Mesh(slotRingGeo, ringMat);
                ring.rotation.x = -Math.PI / 2;
                ring.position.set(sx, 0.302, sz);
                scene.add(ring);
            }

            // 5. Mundo Físico cannon-es (sin WASM, colisiones reales y rebotes naturales)
            const world = new CANNON.World();
            world.gravity.set(0, -34, 0);
            world.broadphase = new CANNON.NaiveBroadphase();
            world.allowSleep = false;

            const diePhysMat = new CANNON.Material("die");
            const feltPhysMat = new CANNON.Material("felt");
            const wallPhysMat = new CANNON.Material("wall");

            world.addContactMaterial(
                new CANNON.ContactMaterial(diePhysMat, feltPhysMat, {
                    friction: 0.44,
                    restitution: 0.28,
                })
            );
            world.addContactMaterial(
                new CANNON.ContactMaterial(diePhysMat, wallPhysMat, {
                    friction: 0.22,
                    restitution: 0.56,
                })
            );
            world.addContactMaterial(
                new CANNON.ContactMaterial(diePhysMat, diePhysMat, {
                    friction: 0.26,
                    restitution: 0.48,
                })
            );

            // Piso físico
            const groundBody = new CANNON.Body({ mass: 0, material: feltPhysMat });
            groundBody.addShape(new CANNON.Plane());
            groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
            world.addBody(groundBody);

            // Paredes invisibles de contención del paño de lanzamiento (delante del riel z = -1.95)
            const addPhysicsWall = (hx: number, hy: number, hz: number, x: number, y: number, z: number) => {
                const body = new CANNON.Body({ mass: 0, material: wallPhysMat });
                body.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)));
                body.position.set(x, y, z);
                world.addBody(body);
            };
            addPhysicsWall(6, 5, 0.5, 0, 5, -2.42); // Barrera frente al riel de guardados
            addPhysicsWall(6, 5, 0.5, 0, 5, 3.85);  // Pared frontal
            addPhysicsWall(0.5, 5, 6, -5.2, 5, 0);  // Pared izquierda
            addPhysicsWall(0.5, 5, 6, 5.2, 5, 0);   // Pared derecha

            // 6. Geometría y Texturas PBR Compartidas de los 5 Dados 3D de Marfil
            const dieGeo = new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 4, 0.14);
            const hitBoxGeo = new THREE.BoxGeometry(DIE_SIZE * 1.24, DIE_SIZE * 1.24, DIE_SIZE * 1.24);
            const hitBoxMat = new THREE.MeshBasicMaterial({ visible: false });
            const decalGeo = new THREE.PlaneGeometry(0.7, 0.7);
            const faceDecalMats: Record<number, THREE.MeshStandardMaterial> = {};
            const disposableTextures: THREE.Texture[] = [feltTex];

            for (let v = 1; v <= 6; v++) {
                const { map, bumpMap } = createFaceTextures(v);
                disposableTextures.push(map, bumpMap);
                faceDecalMats[v] = new THREE.MeshStandardMaterial({
                    map,
                    bumpMap,
                    bumpScale: 0.035,
                    transparent: true,
                    roughness: 0.45,
                    metalness: 0.0,
                    polygonOffset: true,
                    polygonOffsetFactor: -1,
                });
            }

            interface DieEntity {
                index: number;
                group: THREE.Group;
                bodyMat: THREE.MeshPhysicalMaterial;
                body: CANNON.Body;
                feltPos: THREE.Vector3;
                feltQuat: THREE.Quaternion;
                wasLocked: boolean;
                returningToFelt: boolean;
                hitCooldown: number;
            }

            const dieEntities: DieEntity[] = [];
            const pickTargets: THREE.Object3D[] = [];

            const faceConfigs: { val: number; pos: [number, number, number]; rot: [number, number, number] }[] = [
                { val: 1, pos: [0, HALF + 0.003, 0], rot: [-Math.PI / 2, 0, 0] },
                { val: 6, pos: [0, -(HALF + 0.003), 0], rot: [Math.PI / 2, 0, 0] },
                { val: 2, pos: [HALF + 0.003, 0, 0], rot: [0, Math.PI / 2, 0] },
                { val: 5, pos: [-(HALF + 0.003), 0, 0], rot: [0, -Math.PI / 2, 0] },
                { val: 3, pos: [0, 0, HALF + 0.003], rot: [0, 0, 0] },
                { val: 4, pos: [0, 0, -(HALF + 0.003)], rot: [0, Math.PI, 0] },
            ];

            for (let i = 0; i < 5; i++) {
                const group = new THREE.Group();
                group.userData.dieIndex = i;

                const bodyMat = new THREE.MeshPhysicalMaterial({
                    color: 0xfbf5e8,
                    roughness: 0.24,
                    metalness: 0.0,
                    clearcoat: 0.65,
                    clearcoatRoughness: 0.16,
                    emissive: 0x000000,
                    emissiveIntensity: 0,
                });

                const cubeMesh = new THREE.Mesh(dieGeo, bodyMat);
                cubeMesh.castShadow = true;
                cubeMesh.receiveShadow = true;
                cubeMesh.userData.dieIndex = i;
                group.add(cubeMesh);

                // Hitbox invisible un 24% más amplio para que tocar dados con el dedo en móvil sea súper cómodo
                const hitMesh = new THREE.Mesh(hitBoxGeo, hitBoxMat);
                hitMesh.userData.dieIndex = i;
                group.add(hitMesh);
                pickTargets.push(hitMesh);

                for (const fc of faceConfigs) {
                    const plane = new THREE.Mesh(decalGeo, faceDecalMats[fc.val]);
                    plane.position.set(...fc.pos);
                    plane.rotation.set(...fc.rot);
                    plane.userData.dieIndex = i;
                    group.add(plane);
                }

                const [rx, ry, rz] = REST_POSITIONS[i];
                const initVal = propsRef.current.dice[i]?.value || ((i % 6) + 1);
                const initQuat = getUprightQuaternion(initVal);

                group.position.set(rx, ry, rz);
                group.quaternion.copy(initQuat);
                scene.add(group);

                const body = new CANNON.Body({
                    mass: 1.2,
                    material: diePhysMat,
                    linearDamping: 0.18,
                    angularDamping: 0.22,
                });
                body.addShape(new CANNON.Box(new CANNON.Vec3(HALF, HALF, HALF)));
                body.position.set(rx, ry, rz);
                body.quaternion.set(initQuat.x, initQuat.y, initQuat.z, initQuat.w);
                body.type = CANNON.Body.KINEMATIC;
                world.addBody(body);

                const entity: DieEntity = {
                    index: i,
                    group,
                    bodyMat,
                    body,
                    feltPos: new THREE.Vector3(rx, ry, rz),
                    feltQuat: initQuat.clone(),
                    wasLocked: Boolean(propsRef.current.dice[i]?.locked),
                    returningToFelt: false,
                    hitCooldown: 0,
                };

                body.addEventListener("collide", (e: { contact: CANNON.ContactEquation }) => {
                    if (!isRollingPhysics) return;
                    const now = performance.now();
                    if (now - entity.hitCooldown < 60) return;
                    const impact = Math.abs(e.contact.getImpactVelocityAlongNormal());
                    if (impact > 1.5) {
                        entity.hitCooldown = now;
                        const vol = Math.min(0.85, Math.max(0.12, impact / 14));
                        const pitch = 0.85 + Math.random() * 0.35;
                        propsRef.current.playSound("diceHit", { volume: vol, pitch });
                    }
                });

                dieEntities.push(entity);
            }

            // 7. Estado de simulación de tirada física real
            let isRollingPhysics = false;
            let rollStartedAt = 0;
            let settledFrames = 0;
            let hoveredDieIndex = -1;

            const launchRoll = () => {
                if (isRollingPhysics) return;
                const { dice: currentDice } = propsRef.current;

                const unlockedIndices = currentDice
                    .map((d, idx) => (!d.locked ? idx : -1))
                    .filter((idx) => idx !== -1);

                if (unlockedIndices.length === 0) return;

                isRollingPhysics = true;
                rollStartedAt = performance.now();
                settledFrames = 0;
                propsRef.current.onRollStart();
                propsRef.current.playSound("diceHit", { volume: 0.45, pitch: 1.05 });

                // Lanzar todos los dados sueltos desde el borde frontal/izquierdo con impulso y giro real
                unlockedIndices.forEach((dieIdx, orderIdx) => {
                    const ent = dieEntities[dieIdx];
                    ent.returningToFelt = false;
                    ent.body.type = CANNON.Body.DYNAMIC;
                    ent.body.mass = 1.2;
                    ent.body.updateMassProperties();
                    ent.body.wakeUp();

                    // Posición de salida separada para evitar superposición inicial
                    const spreadX = -2.8 + orderIdx * 1.35 + (Math.random() - 0.5) * 0.4;
                    const startY = 3.0 + orderIdx * 0.32 + Math.random() * 0.4;
                    const startZ = 2.4 + (Math.random() - 0.5) * 0.6;
                    ent.body.position.set(spreadX, startY, startZ);

                    // Rotación aleatoria inicial
                    const randEuler = new THREE.Euler(
                        Math.random() * Math.PI * 2,
                        Math.random() * Math.PI * 2,
                        Math.random() * Math.PI * 2
                    );
                    const rq = new THREE.Quaternion().setFromEuler(randEuler);
                    ent.body.quaternion.set(rq.x, rq.y, rq.z, rq.w);

                    // Velocidad lineal hacia el centro/fondo del paño + rebote vivo
                    ent.body.velocity.set(
                        (Math.random() - 0.5) * 6.5 - spreadX * 0.45,
                        -1.5 - Math.random() * 2.5,
                        -6.8 - Math.random() * 4.2
                    );

                    // Giro 3D fuerte en los 3 ejes
                    ent.body.angularVelocity.set(
                        (Math.random() - 0.5) * 26,
                        (Math.random() - 0.5) * 22,
                        (Math.random() - 0.5) * 26
                    );
                });

                // Asegurar que los dados bloqueados queden fuera del espacio físico de colisión
                currentDice.forEach((d, idx) => {
                    if (d.locked) {
                        const ent = dieEntities[idx];
                        ent.body.type = CANNON.Body.KINEMATIC;
                        ent.body.velocity.set(0, 0, 0);
                        ent.body.angularVelocity.set(0, 0, 0);
                        ent.body.position.set(0, 25 + idx * 2, -10);
                    }
                });
            };

            const resetToRest = () => {
                isRollingPhysics = false;
                dieEntities.forEach((ent, idx) => {
                    const [rx, ry, rz] = REST_POSITIONS[idx];
                    ent.wasLocked = false;
                    ent.returningToFelt = true;
                    ent.feltPos.set(rx, ry, rz);
                    ent.feltQuat.copy(getUprightQuaternion((idx % 6) + 1));
                    ent.body.type = CANNON.Body.KINEMATIC;
                    ent.body.velocity.set(0, 0, 0);
                    ent.body.angularVelocity.set(0, 0, 0);
                    ent.body.position.set(rx, ry, rz);
                });
            };

            launchRollRef.current = launchRoll;
            resetToRestRef.current = resetToRest;

            // 8. Raycasting para clic/tap directo en cualquier dado 3D
            const raycaster = new THREE.Raycaster();
            const pointer = new THREE.Vector2();
            let pointerDownPos = { x: 0, y: 0 };

            const hitTestDie = (clientX: number, clientY: number): number => {
                const rect = renderer.domElement.getBoundingClientRect();
                if (rect.width === 0 || rect.height === 0) return -1;
                pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
                pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
                raycaster.setFromCamera(pointer, camera);
                const hits = raycaster.intersectObjects(pickTargets, false);
                if (hits.length > 0 && typeof hits[0].object.userData.dieIndex === "number") {
                    return hits[0].object.userData.dieIndex;
                }
                return -1;
            };

            const onPointerDown = (e: PointerEvent) => {
                pointerDownPos = { x: e.clientX, y: e.clientY };
            };

            const onPointerUp = (e: PointerEvent) => {
                if (isRollingPhysics || !propsRef.current.canInteract) return;
                const dx = e.clientX - pointerDownPos.x;
                const dy = e.clientY - pointerDownPos.y;
                if (Math.hypot(dx, dy) > 12) return; // Ignorar arrastres
                const idx = hitTestDie(e.clientX, e.clientY);
                if (idx >= 0) {
                    propsRef.current.onToggleLock(idx);
                }
            };

            const onPointerMove = (e: PointerEvent) => {
                if (isRollingPhysics || !propsRef.current.canInteract) {
                    hoveredDieIndex = -1;
                    renderer.domElement.style.cursor = "default";
                    return;
                }
                const idx = hitTestDie(e.clientX, e.clientY);
                hoveredDieIndex = idx;
                renderer.domElement.style.cursor = idx >= 0 ? "pointer" : "default";
            };

            const onPointerLeave = () => {
                hoveredDieIndex = -1;
                renderer.domElement.style.cursor = "default";
            };

            renderer.domElement.addEventListener("pointerdown", onPointerDown);
            renderer.domElement.addEventListener("pointerup", onPointerUp);
            renderer.domElement.addEventListener("pointermove", onPointerMove);
            renderer.domElement.addEventListener("pointerleave", onPointerLeave);

            // ResizeObserver
            const ro = new ResizeObserver((entries) => {
                for (const entry of entries) {
                    updateCameraLayout(entry.contentRect.width, entry.contentRect.height);
                }
            });
            ro.observe(container);

            // 9. Loop principal 60 FPS (física + deslizamiento fluido al riel + render)
            let rafId = 0;
            let lastTime = performance.now();
            const tempTargetPos = new THREE.Vector3();
            const tempTargetQuat = new THREE.Quaternion();

            const animate = (now: number) => {
                rafId = requestAnimationFrame(animate);
                const dt = Math.min(0.05, (now - lastTime) / 1000);
                lastTime = now;

                const { dice: curDice, lockOrder: curLockOrder } = propsRef.current;

                // Construir orden secuencial de casilleros ocupados (0, 1, 2...)
                const validOrder = (curLockOrder || []).filter((i) => curDice[i]?.locked);
                for (let i = 0; i < curDice.length; i++) {
                    if (curDice[i]?.locked && !validOrder.includes(i)) validOrder.push(i);
                }

                // Iluminar los aros de bronce de los casilleros ocupados
                for (let s = 0; s < 5; s++) {
                    const occupied = s < validOrder.length;
                    slotRingMaterials[s].color.setHex(occupied ? 0xfbbf24 : 0x7a5620);
                    slotRingMaterials[s].emissive.setHex(occupied ? 0x6b3e00 : 0x000000);
                }

                // Avanzar física si estamos rodando
                if (isRollingPhysics) {
                    world.step(1 / 60, dt, 4);

                    const elapsed = now - rollStartedAt;
                    let allSettled = true;

                    for (let i = 0; i < 5; i++) {
                        if (curDice[i]?.locked) continue;
                        const ent = dieEntities[i];

                        ent.group.position.set(ent.body.position.x, ent.body.position.y, ent.body.position.z);
                        ent.group.quaternion.set(
                            ent.body.quaternion.x,
                            ent.body.quaternion.y,
                            ent.body.quaternion.z,
                            ent.body.quaternion.w
                        );

                        const linSpeed = ent.body.velocity.length();
                        const angSpeed = ent.body.angularVelocity.length();

                        // Evitar que algún dado quede apoyado en ángulo contra una pared
                        if (elapsed > 1450 && linSpeed < 0.25 && angSpeed < 0.25) {
                            const { maxDot } = readTopFace(ent.group.quaternion);
                            if (maxDot < 0.92) {
                                ent.body.velocity.set(-ent.body.position.x * 0.8, 1.8, -ent.body.position.z * 0.8);
                                ent.body.angularVelocity.set(3, 1, 3);
                                allSettled = false;
                            }
                        }

                        if (linSpeed > 0.09 || angSpeed > 0.14) {
                            allSettled = false;
                        }
                    }

                    if (elapsed > 520 && allSettled) {
                        settledFrames++;
                    } else {
                        settledFrames = 0;
                    }

                    // Finalizar tirada cuando todos se detuvieron naturalmente (o tope de 2.2s)
                    if (settledFrames >= 8 || elapsed > 2200) {
                        isRollingPhysics = false;
                        const resolvedValues: number[] = [];

                        for (let i = 0; i < 5; i++) {
                            const ent = dieEntities[i];
                            if (curDice[i]?.locked) {
                                resolvedValues.push(curDice[i].value);
                            } else {
                                const { value } = readTopFace(ent.group.quaternion);
                                resolvedValues.push(value);

                                // Congelar en reposo exacto y guardar su posición en el paño
                                ent.body.velocity.set(0, 0, 0);
                                ent.body.angularVelocity.set(0, 0, 0);
                                ent.body.type = CANNON.Body.KINEMATIC;

                                ent.feltPos.set(
                                    THREE.MathUtils.clamp(ent.group.position.x, -4.3, 4.3),
                                    HALF,
                                    THREE.MathUtils.clamp(ent.group.position.z, -1.35, 3.1)
                                );
                                // Aplanar ligeramente la rotación al suelo conservando su ángulo Y natural
                                const flatQ = getUprightQuaternion(value);
                                const euler = new THREE.Euler().setFromQuaternion(ent.group.quaternion, "YXZ");
                                const yawQ = new THREE.Quaternion().setFromAxisAngle(
                                    new THREE.Vector3(0, 1, 0),
                                    euler.y
                                );
                                ent.feltQuat.copy(yawQ).multiply(flatQ);
                            }
                        }

                        propsRef.current.onRollComplete(resolvedValues);
                    }
                }

                // Interpolación suave 60fps para dados bloqueados (en el riel secuencial) y dados regresando al paño
                const lerpAlpha = 1 - Math.exp(-14 * dt);

                for (let i = 0; i < 5; i++) {
                    const ent = dieEntities[i];
                    const dieState = curDice[i];
                    const isLocked = Boolean(dieState?.locked);
                    const isHovered = hoveredDieIndex === i;

                    // Detectar transición bloqueado <-> libre
                    if (isLocked && !ent.wasLocked) {
                        ent.wasLocked = true;
                        ent.returningToFelt = false;
                        ent.body.type = CANNON.Body.KINEMATIC;
                        ent.body.velocity.set(0, 0, 0);
                        ent.body.angularVelocity.set(0, 0, 0);
                        ent.body.position.set(0, 25 + i * 2, -10);
                    } else if (!isLocked && ent.wasLocked) {
                        ent.wasLocked = false;
                        ent.returningToFelt = true;
                    }

                    // Tintado dorado sutil en dados bloqueados y brillo al pasar el cursor
                    if (isLocked) {
                        ent.bodyMat.color.setHex(0xfff1c9);
                        ent.bodyMat.emissive.setHex(isHovered ? 0xb45309 : 0x78350f);
                        ent.bodyMat.emissiveIntensity = isHovered ? 0.32 : 0.16;
                    } else {
                        ent.bodyMat.color.setHex(0xfbf5e8);
                        ent.bodyMat.emissive.setHex(isHovered ? 0x92400e : 0x000000);
                        ent.bodyMat.emissiveIntensity = isHovered ? 0.2 : 0;
                    }

                    if (isLocked) {
                        const slotIdx = Math.max(0, Math.min(4, validOrder.indexOf(i)));
                        const [sx, sy, sz] = RACK_SLOTS[slotIdx];
                        tempTargetPos.set(sx, isHovered ? sy + 0.12 : sy, sz);
                        tempTargetQuat.copy(getUprightQuaternion(dieState.value));

                        ent.group.position.lerp(tempTargetPos, lerpAlpha);
                        ent.group.quaternion.slerp(tempTargetQuat, lerpAlpha);
                        ent.group.scale.lerp(new THREE.Vector3(0.88, 0.88, 0.88), lerpAlpha);
                    } else if (!isRollingPhysics) {
                        tempTargetPos.set(
                            ent.feltPos.x,
                            isHovered ? ent.feltPos.y + 0.12 : ent.feltPos.y,
                            ent.feltPos.z
                        );
                        ent.group.position.lerp(tempTargetPos, lerpAlpha);
                        ent.group.quaternion.slerp(ent.feltQuat, lerpAlpha);
                        ent.group.scale.lerp(new THREE.Vector3(1, 1, 1), lerpAlpha);
                    }
                }

                renderer.render(scene, camera);
            };

            rafId = requestAnimationFrame(animate);

            return () => {
                cancelAnimationFrame(rafId);
                ro.disconnect();
                renderer.domElement.removeEventListener("pointerdown", onPointerDown);
                renderer.domElement.removeEventListener("pointerup", onPointerUp);
                renderer.domElement.removeEventListener("pointermove", onPointerMove);
                renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
                launchRollRef.current = null;
                resetToRestRef.current = null;

                dieGeo.dispose();
                hitBoxGeo.dispose();
                hitBoxMat.dispose();
                surroundGeo.dispose();
                surroundMat.dispose();
                decalGeo.dispose();
                floorGeo.dispose();
                floorMat.dispose();
                woodMat.dispose();
                brassMat.dispose();
                slotPadGeo.dispose();
                slotPadMat.dispose();
                slotRingGeo.dispose();
                slotRingMaterials.forEach((m) => m.dispose());
                Object.values(faceDecalMats).forEach((m) => m.dispose());
                dieEntities.forEach((e) => e.bodyMat.dispose());
                disposableTextures.forEach((t) => t.dispose());
                envRT.dispose();
                pmrem.dispose();
                renderer.dispose();

                if (renderer.domElement.parentNode === container) {
                    container.removeChild(renderer.domElement);
                }
            };
        }, []);

        return (
            <div
                ref={containerRef}
                className="h-full w-full select-none touch-manipulation"
            />
        );
}

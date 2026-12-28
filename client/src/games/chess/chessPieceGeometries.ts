import * as THREE from 'three';

/**
 * Procedural Staunton-inspired 3D chess piece geometries built solely with
 * Three.js primitives (LatheGeometry, ExtrudeGeometry, CylinderGeometry, SphereGeometry, BoxGeometry).
 * Cached as singletons to maximize rendering performance across all 64 squares & multiple tables.
 */

function createLathe(points: [number, number][], segments = 24): THREE.LatheGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.computeVertexNormals();
  return geo;
}

export interface ChessPieceGeometryCache {
  pawnBody: THREE.LatheGeometry;
  pawnHead: THREE.SphereGeometry;
  rookBody: THREE.LatheGeometry;
  rookMerlon: THREE.BoxGeometry;
  knightBase: THREE.LatheGeometry;
  knightHead: THREE.ExtrudeGeometry;
  knightEar: THREE.ConeGeometry;
  bishopBody: THREE.LatheGeometry;
  bishopMitre: THREE.SphereGeometry;
  bishopFinial: THREE.SphereGeometry;
  queenBody: THREE.LatheGeometry;
  queenOrb: THREE.SphereGeometry;
  queenCrownPearl: THREE.SphereGeometry;
  kingBody: THREE.LatheGeometry;
  kingCrossV: THREE.BoxGeometry;
  kingCrossH: THREE.BoxGeometry;
  feltBase: THREE.CylinderGeometry;
}

let cachedGeometries: ChessPieceGeometryCache | null = null;

function buildKnightHeadGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // Sculpted side-profile of a classical chess knight facing +X (rotated in component to face opponent)
  shape.moveTo(-0.042, 0.0);
  shape.quadraticCurveTo(-0.056, 0.055, -0.048, 0.115); // Back of neck / mane
  shape.quadraticCurveTo(-0.036, 0.17, -0.008, 0.195); // Top crest
  shape.lineTo(0.015, 0.205); // Forehead
  shape.lineTo(0.062, 0.158); // Bridge of nose
  shape.quadraticCurveTo(0.072, 0.145, 0.058, 0.125); // Muzzle tip
  shape.lineTo(0.032, 0.115); // Jawline
  shape.quadraticCurveTo(0.012, 0.105, 0.022, 0.065); // Throat arch
  shape.quadraticCurveTo(0.036, 0.03, 0.044, 0.0); // Chest base
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 0.052,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 3,
    curveSegments: 10,
  });
  // Center Z depth around 0
  extrude.translate(0, 0, -0.026);
  // Rotate so the knight faces -Z (toward Black for White pieces)
  extrude.rotateY(Math.PI / 2);
  extrude.computeVertexNormals();
  return extrude;
}

export function getChessPieceGeometries(): ChessPieceGeometryCache {
  if (cachedGeometries) return cachedGeometries;

  // Pawn: height ~0.23
  const pawnBody = createLathe([
    [0.0, 0.0],
    [0.078, 0.0],
    [0.08, 0.016],
    [0.072, 0.028],
    [0.058, 0.042],
    [0.046, 0.058],
    [0.035, 0.108],
    [0.027, 0.142],
    [0.046, 0.152],
    [0.032, 0.162],
    [0.022, 0.168],
    [0.0, 0.168],
  ]);
  const pawnHead = new THREE.SphereGeometry(0.041, 20, 16);

  // Rook: height ~0.285
  const rookBody = createLathe([
    [0.0, 0.0],
    [0.088, 0.0],
    [0.09, 0.018],
    [0.08, 0.034],
    [0.064, 0.052],
    [0.052, 0.07],
    [0.046, 0.168],
    [0.058, 0.185],
    [0.072, 0.205],
    [0.074, 0.245],
    [0.052, 0.245],
    [0.052, 0.228],
    [0.0, 0.228],
  ]);
  const rookMerlon = new THREE.BoxGeometry(0.024, 0.034, 0.022);

  // Knight: base + extruded head + ears (total height ~0.30)
  const knightBase = createLathe([
    [0.0, 0.0],
    [0.088, 0.0],
    [0.09, 0.018],
    [0.078, 0.036],
    [0.062, 0.055],
    [0.052, 0.075],
    [0.048, 0.085],
    [0.0, 0.085],
  ]);
  const knightHead = buildKnightHeadGeometry();
  const knightEar = new THREE.ConeGeometry(0.012, 0.032, 8);

  // Bishop: height ~0.335
  const bishopBody = createLathe([
    [0.0, 0.0],
    [0.088, 0.0],
    [0.09, 0.018],
    [0.078, 0.036],
    [0.062, 0.058],
    [0.044, 0.088],
    [0.034, 0.165],
    [0.054, 0.18],
    [0.042, 0.194],
    [0.032, 0.208],
    [0.0, 0.208],
  ]);
  const bishopMitre = new THREE.SphereGeometry(0.046, 20, 16);
  bishopMitre.scale(0.92, 1.38, 0.92);
  const bishopFinial = new THREE.SphereGeometry(0.017, 14, 12);

  // Queen: height ~0.39
  const queenBody = createLathe([
    [0.0, 0.0],
    [0.096, 0.0],
    [0.098, 0.02],
    [0.086, 0.04],
    [0.068, 0.064],
    [0.048, 0.102],
    [0.038, 0.205],
    [0.062, 0.222],
    [0.046, 0.238],
    [0.052, 0.278],
    [0.07, 0.312],
    [0.054, 0.318],
    [0.038, 0.305],
    [0.0, 0.305],
  ]);
  const queenOrb = new THREE.SphereGeometry(0.024, 16, 14);
  const queenCrownPearl = new THREE.SphereGeometry(0.012, 10, 8);

  // King: height ~0.44
  const kingBody = createLathe([
    [0.0, 0.0],
    [0.1, 0.0],
    [0.102, 0.022],
    [0.09, 0.044],
    [0.072, 0.07],
    [0.05, 0.115],
    [0.04, 0.225],
    [0.068, 0.244],
    [0.05, 0.26],
    [0.056, 0.305],
    [0.074, 0.342],
    [0.058, 0.354],
    [0.032, 0.362],
    [0.0, 0.362],
  ]);
  const kingCrossV = new THREE.BoxGeometry(0.018, 0.072, 0.018);
  const kingCrossH = new THREE.BoxGeometry(0.054, 0.018, 0.018);

  const feltBase = new THREE.CylinderGeometry(0.075, 0.075, 0.005, 20);

  cachedGeometries = {
    pawnBody,
    pawnHead,
    rookBody,
    rookMerlon,
    knightBase,
    knightHead,
    knightEar,
    bishopBody,
    bishopMitre,
    bishopFinial,
    queenBody,
    queenOrb,
    queenCrownPearl,
    kingBody,
    kingCrossV,
    kingCrossH,
    feltBase,
  };

  return cachedGeometries;
}

// Every satellite is drawn as a tiny satellite model (body + two solar panels) using one InstancedMesh,
// so thousands of them cost a single draw call. The selected satellite gets its own larger, glowing copy.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const CAPACITY = 40000;

/** Unit-wide satellite: gold body, blue solar panels along X, a short antenna along Y. Vertex coloured. */
function satelliteGeometry() {
  const part = (w, h, d, x, y, hex) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, 0);
    const c = new THREE.Color(hex);
    const colors = [];
    for (let i = 0; i < g.attributes.position.count; i++) colors.push(c.r, c.g, c.b);
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return g;
  };
  return mergeGeometries([
    part(0.26, 0.26, 0.26, 0, 0, 0xd8b45a), // body
    part(0.36, 0.02, 0.22, -0.31, 0, 0x2f6fe0), // panels
    part(0.36, 0.02, 0.22, 0.31, 0, 0x2f6fe0),
    part(0.03, 0.18, 0.03, 0, 0.2, 0xdddddd), // antenna
  ]);
}

const up = new THREE.Vector3();
const east = new THREE.Vector3();
const nadirSide = new THREE.Vector3();
const pos = new THREE.Vector3();

/** Orients a satellite so its panels run east-west and its antenna points away from the Earth. */
function place(matrix, x, y, z, scale) {
  pos.set(x, y, z);
  up.copy(pos).normalize();
  east.set(up.z, 0, -up.x);
  if (east.lengthSq() < 1e-6) east.set(1, 0, 0); // -- directly over a pole
  east.normalize();
  nadirSide.crossVectors(east, up);
  matrix.makeBasis(east.multiplyScalar(scale), up.multiplyScalar(scale), nadirSide.multiplyScalar(scale));
  matrix.setPosition(x, y, z);
  return matrix;
}

export function createFleet() {
  const geometry = satelliteGeometry();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x1d2a44 });
  const highlight = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xaa8a20 });

  const swarm = new THREE.InstancedMesh(geometry, material, CAPACITY);
  swarm.count = 0;
  swarm.frustumCulled = false; // -- instances span the whole sky; the mesh's own bounds mean nothing
  const selected = new THREE.Mesh(geometry, highlight);
  selected.frustumCulled = false;
  selected.visible = false;
  const group = new THREE.Group();
  group.add(swarm, selected);

  let coords = new Float32Array(0); // -- world x,y,z per satellite
  let ids = [];
  let hiddenId = null;
  let laidOutScale = 0;
  const matrix = new THREE.Matrix4();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);

  const layout = (scale) => {
    laidOutScale = scale;
    for (let i = 0; i < ids.length; i++) {
      if (ids[i] === hiddenId) swarm.setMatrixAt(i, zero);
      else swarm.setMatrixAt(i, place(matrix, coords[i * 3], coords[i * 3 + 1], coords[i * 3 + 2], scale));
    }
    swarm.instanceMatrix.needsUpdate = true;
  };

  return {
    group,
    /** list: [{ id, x, y, z }] in world units. */
    setPositions(list, scale) {
      const n = Math.min(list.length, CAPACITY);
      if (coords.length < n * 3) coords = new Float32Array(n * 3);
      ids = new Array(n);
      for (let i = 0; i < n; i++) {
        ids[i] = list[i].id;
        coords[i * 3] = list[i].x;
        coords[i * 3 + 1] = list[i].y;
        coords[i * 3 + 2] = list[i].z;
      }
      swarm.count = n;
      layout(scale);
    },
    /** Called every frame: icons keep a steady size on screen as the camera zooms. */
    setScale(scale) {
      if (Math.abs(scale - laidOutScale) / Math.max(laidOutScale, 1e-6) > 0.04) layout(scale);
    },
    /** The selected satellite is drawn separately (and larger); hide its instance from the swarm. */
    setSelected(id, worldPos, scale) {
      if (id !== hiddenId) {
        hiddenId = id;
        layout(laidOutScale);
      }
      selected.visible = id != null && !!worldPos;
      if (selected.visible) {
        place(matrix, worldPos.x, worldPos.y, worldPos.z, scale * 2.2);
        selected.matrix.copy(matrix);
        selected.matrixAutoUpdate = false;
        selected.matrixWorldNeedsUpdate = true;
      }
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      highlight.dispose();
      swarm.dispose();
    },
  };
}

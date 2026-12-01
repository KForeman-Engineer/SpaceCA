// A low-poly, faceted Earth: an icosphere whose faces are coloured from the blue marble texture,
// with land faces extruded slightly so the continents stand proud of the ocean.
import * as THREE from 'three';

export const GLOBE_R = 100; // -- three-globe world units, so overlays (paths, markers) line up
const LAND_HEIGHT = 1.4;
const DETAIL = 14; // -- 20 * (14 + 1)^2 = 4500 faces

/** Loads an image and returns its pixels (downscaled: one sample per face is all we need). */
export function loadImageData(url, width = 1024, height = 512) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, width, height);
      resolve(ctx.getImageData(0, 0, width, height));
    };
    img.onerror = reject;
    img.src = url;
  });
}

/** Ocean is blue-dominant in the texture; land is green/brown and ice caps are white. */
const isWater = (r, g, b) => b > r * 1.12 && b >= g * 0.92;

export function buildEarth(imageData) {
  const { data, width, height } = imageData;
  const geometry = new THREE.IcosahedronGeometry(GLOBE_R, DETAIL); // non-indexed: every face is independent
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const color = new THREE.Color();
  const lift = 1 + LAND_HEIGHT / GLOBE_R;

  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    // -- same lat/lng convention as three-globe, so the texture lines up with markers and paths
    const lat = (Math.asin(cy / Math.hypot(cx, cy, cz)) * 180) / Math.PI;
    let lng = 90 - (Math.atan2(cz, cx) * 180) / Math.PI;
    if (lng > 180) lng -= 360;
    if (lng < -180) lng += 360;
    const px = Math.min(width - 1, Math.floor(((lng + 180) / 360) * width));
    const py = Math.min(height - 1, Math.max(0, Math.floor(((90 - lat) / 180) * height)));
    const k = (py * width + px) * 4;
    const [r, g, b] = [data[k], data[k + 1], data[k + 2]];
    const water = isWater(r, g, b);
    color.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);

    for (let j = 0; j < 3; j++) {
      colors.set([color.r, color.g, color.b], (i + j) * 3);
      if (!water) pos.setXYZ(i + j, pos.getX(i + j) * lift, pos.getY(i + j) * lift, pos.getZ(i + j) * lift);
    }
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const land = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 })
  );
  // -- sits at sea level under the faces so the gaps between raised and flat faces read as cliffs, not holes
  const sea = new THREE.Mesh(
    new THREE.IcosahedronGeometry(GLOBE_R * 0.995, 6),
    new THREE.MeshStandardMaterial({ color: 0x0a2548, flatShading: true, roughness: 1, metalness: 0 })
  );
  const group = new THREE.Group();
  group.add(sea, land);
  group.userData.dispose = () => {
    for (const m of [land, sea]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  };
  return group;
}

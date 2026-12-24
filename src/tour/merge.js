// Gộp các khối đứng yên có cùng chất liệu thành một, để điện thoại vẽ vài chục lượt thay vì cả nghìn.
import * as THREE from "three";

/** Khối một màu, không hoa văn, cùng độ tự sáng thì gộp được. Màu chuyển vào từng đỉnh, nên khác màu vẫn chung một khối. */
function mergeKey({ material, castShadow, receiveShadow, userData }) {
  if (Array.isArray(material) || material.map || material.transparent || userData.seeThrough) return null;
  return [material.type, material.toneMapped, material.emissive?.getHex(), material.roughness, material.side, castShadow, receiveShadow].join("|");
}

function joinMeshes(root, meshes) {
  const toRoot = root.matrixWorld.clone().invert();
  const parts = meshes.map((mesh) => {
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    return { geometry: geometry.applyMatrix4(mesh.matrixWorld).applyMatrix4(toRoot), color: mesh.material.color };
  });
  const count = parts.reduce((sum, { geometry }) => sum + geometry.attributes.position.count, 0);
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  let start = 0;
  for (const part of parts) {
    const { attributes } = part.geometry;
    position.set(attributes.position.array, start * 3);
    normal.set(attributes.normal.array, start * 3);
    for (let i = 0; i < attributes.position.count; i++) part.color.toArray(color, (start + i) * 3);
    start += attributes.position.count;
    part.geometry.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));

  const [{ material: first, castShadow, receiveShadow }] = meshes;
  const material = first.clone();
  material.color.set(0xffffff);
  material.vertexColors = true;
  return Object.assign(new THREE.Mesh(geometry, material), { castShadow, receiveShadow });
}

/** Gộp mọi khối bên trong root, trừ những nhóm được dời hay mở riêng. */
export function mergeStill(root, separate = []) {
  root.updateWorldMatrix(true, true);
  const apart = new Set(separate);
  const batches = new Map();
  (function collect(object) {
    if (apart.has(object)) return;
    const key = object.isMesh ? mergeKey(object) : null;
    if (key) batches.set(key, [...(batches.get(key) ?? []), object]);
    object.children.forEach(collect);
  })(root);
  for (const meshes of batches.values()) {
    if (meshes.length < 2) continue;
    root.add(joinMeshes(root, meshes));
    for (const mesh of meshes) {
      mesh.parent.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

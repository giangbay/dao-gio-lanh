// Nhân vật của khách: một người nhỏ có tay chân cử động, đứng cao khoảng 1,5 m.
import * as THREE from "three";

const paint = (color, roughness = 0.75) => new THREE.MeshStandardMaterial({ color, roughness });

function part(parent, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
/** Tay hoặc chân: xoay quanh đầu trên. */
function limb(parent, x, y, length, width, material, endMaterial) {
  const joint = new THREE.Group();
  joint.position.set(x, y, 0);
  parent.add(joint);
  part(joint, new THREE.CylinderGeometry(width, width * 0.86, length, 10), material, 0, -length / 2, 0);
  part(joint, new THREE.SphereGeometry(width * 1.15, 12, 10), endMaterial, 0, -length, endMaterial.userData.shoe ? width * 0.5 : 0);
  return joint;
}

/** Vệt bóng tròn dưới chân, rẻ hơn tính bóng đổ mỗi khung hình. */
export function footShadow(radius) {
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x1a1208, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  disc.position.y = 0.02;
  disc.userData.seeThrough = true;
  return disc;
}

export function createVisitor() {
  const body = new THREE.Group();
  const figure = new THREE.Group();
  body.add(figure, footShadow(0.24));
  const skin = paint(0xf0c3a0);
  const shirt = paint(0x1d4fa3);
  const jeans = paint(0x2f3b52);
  const hair = paint(0x2a1c16);
  const shoe = paint(0xf4f1ea);
  shoe.userData.shoe = true;

  const legs = [-1, 1].map((side) => limb(figure, side * 0.085, 0.56, 0.5, 0.07, jeans, shoe));
  part(figure, new THREE.CylinderGeometry(0.15, 0.185, 0.46, 18), shirt, 0, 0.78, 0);
  part(figure, new THREE.SphereGeometry(0.152, 18, 12), shirt, 0, 1.0, 0).scale.y = 0.55;
  const arms = [-1, 1].map((side) => limb(figure, side * 0.2, 1.0, 0.36, 0.05, shirt, skin));
  const head = new THREE.Group();
  head.position.y = 1.26;
  figure.add(head);
  part(head, new THREE.SphereGeometry(0.19, 24, 18), skin, 0, 0, 0);
  part(head, new THREE.SphereGeometry(0.202, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, 0, 0.018, -0.018);
  part(head, new THREE.SphereGeometry(0.1, 14, 10), hair, 0, 0.02, -0.15);
  [-1, 1].forEach((side) => part(head, new THREE.SphereGeometry(0.021, 10, 8), hair, side * 0.066, -0.005, 0.178));
  // Túi đeo chéo màu vàng bóng đèn của website, để dễ nhận ra mình giữa đám bàn ghế.
  const bag = paint(0xffc94d);
  part(figure, new THREE.BoxGeometry(0.17, 0.15, 0.07), bag, 0.19, 0.64, 0.05);
  const strap = part(figure, new THREE.TorusGeometry(0.2, 0.013, 6, 28), bag, 0, 0.84, 0);
  strap.rotation.set(0, 0, 0.62);
  strap.scale.set(0.86, 1.2, 0.9);

  let stride = 0;
  let swing = 0;
  return {
    body,
    height: 1.5,
    /** Trả về true khi tay chân chưa về tư thế đứng. */
    animate(seconds, walking) {
      swing += ((walking ? 1 : 0) - swing) * Math.min(1, seconds * 10);
      if (walking) stride += seconds * 9;
      if (!walking && swing < 0.01) swing = 0;
      const angle = Math.sin(stride) * 0.72 * swing;
      legs[0].rotation.x = angle;
      legs[1].rotation.x = -angle;
      arms[0].rotation.x = -angle * 0.8;
      arms[1].rotation.x = angle * 0.8;
      arms[0].rotation.z = -0.1;
      arms[1].rotation.z = 0.1;
      figure.position.y = Math.abs(Math.cos(stride)) * 0.035 * swing;
      return swing > 0;
    },
  };
}

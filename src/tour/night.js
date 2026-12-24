// Trời từ chiều sang nửa đêm, và pháo hoa trên nóc nhà. amount: 0 là ban ngày, 1 là nửa đêm.
import * as THREE from "three";
import { drawTexture, random } from "./shapes.js";

const SKY = [[0, 0xe4edf6], [0.24, 0xf8d9bd], [0.38, 0xb9b3dc], [0.54, 0x5567ab], [0.76, 0x24326b], [1, 0x0b1436]].map(([at, color]) => [at, new THREE.Color(color)]);
const DAY = { air: new THREE.Color(0xfff4e0), sun: new THREE.Color(0xfff0d0) };
const NIGHT = { air: new THREE.Color(0x6f86c9), sun: new THREE.Color(0x8fa8e8) };
const BURSTS = 9;
const SPARKS = 130;
const COLORS = [0xffd36b, 0xff8fb4, 0x7fd0ff, 0xfff3cf, 0xff6b57].map((color) => new THREE.Color(color));

/** Dãy nhà bên kia phố, chỉ là hình khối tối có ô cửa sáng đèn: đứng ban công nhìn ra thì thấy phố, không thấy khoảng trống. */
function buildTown() {
  const town = new THREE.Group();
  const windows = drawTexture(128, 256, (c, w, h) => {
    const r = random(51);
    c.fillStyle = "#141c3a";
    c.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 4; x++) {
        c.fillStyle = r() > 0.52 ? ["#ffcf7a", "#ffe2ab", "#f7b35c"][Math.floor(r() * 3)] : "#1d2850";
        c.fillRect(x * 32 + 8, y * 32 + 7, 16, 18);
      }
    }
  });
  const r = random(8);
  for (let i = 0; i < 13; i++) {
    const [width, height] = [4 + r() * 1.6, 8 + r() * 10];
    const front = new THREE.MeshBasicMaterial({ map: windows.clone(), toneMapped: false, fog: false });
    front.map.needsUpdate = true;
    front.map.repeat.set(1, height / 16);
    front.map.offset.set(0, Math.floor(r() * 8) / 8);
    const side = new THREE.MeshBasicMaterial({ color: 0x10172f, fog: false });
    const house = new THREE.Mesh(new THREE.BoxGeometry(width, height, 5), [side, side, side, side, side, front]);
    house.position.set((i - 6) * 5.7, height / 2 - 0.4, 27 + r() * 2);
    town.add(house);
  }
  town.traverse((part) => (part.userData.seeThrough = true));
  town.visible = false;
  return town;
}

/** air, sun: hai nguồn sáng chung của mô hình; ground: mặt đất và lòng đường, ngả dần theo màu trời. */
export function createNight({ scene, air, sun, ground }) {
  const soil = ground.map(({ material }) => ({ material, day: material.color.clone() }));
  const sky = new THREE.Color();
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 34, 92);
  const base = { air: air.intensity, sun: sun.intensity };

  const position = new Float32Array(BURSTS * SPARKS * 3).fill(-999);
  const color = new Float32Array(BURSTS * SPARKS * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  // Hạt tròn sáng ở giữa, nhoè dần ra mép.
  const dot = drawTexture(64, 64, (c) => {
    const shade = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    if (!shade) return;
    shade.addColorStop(0, "rgba(255,255,255,1)");
    shade.addColorStop(0.25, "rgba(255,255,255,.85)");
    shade.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = shade;
    c.fillRect(0, 0, 64, 64);
  });
  const show = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 0.8, map: dot, toneMapped: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  show.frustumCulled = false;
  show.visible = false;
  show.userData.seeThrough = true;
  scene.add(show);
  const town = buildTown();
  scene.add(town);

  const directions = Array.from({ length: SPARKS }, (_, i) => {
    // Rải đều trên mặt cầu, thêm chút lệch để không ra hình khuôn.
    const y = 1 - (2 * (i + 0.5)) / SPARKS;
    const turn = i * 2.39996;
    const flat = Math.sqrt(1 - y * y);
    const force = 0.82 + ((i * 7919) % 100) / 280;
    return [Math.cos(turn) * flat * force, y * force, Math.sin(turn) * flat * force];
  });
  const bursts = Array.from({ length: BURSTS }, (_, i) => ({ age: -i * 0.42, turn: i }));
  function aimBurst(burst) {
    burst.turn += BURSTS;
    const side = ((burst.turn * 37) % 100) / 100;
    // Luân phiên phía sau nhà, ngoài phố và cuối phố, để đứng ban công, đứng dưới đường hay đang quay lại đều thấy.
    const high = 13 + ((burst.turn * 53) % 9);
    burst.at = [[side * 30 - 15, high, 34], [side * 26 - 13, high + 2, -17], [side * 26 - 13, high + 2, -17], [-24, high, side * 20 - 6]][burst.turn % 4];
    burst.size = 5.4 + ((burst.turn * 29) % 10) / 4;
    burst.color = COLORS[burst.turn % COLORS.length];
    burst.life = 2.5 + ((burst.turn * 13) % 10) / 12;
  }
  bursts.forEach(aimBurst);

  function drawBurst(burst, index) {
    const t = burst.age / burst.life;
    const spread = burst.size * (1 - Math.exp(-3.4 * Math.max(0, t)));
    const fade = t <= 0 ? 0 : Math.min(1, t * 14) * (1 - t) ** 1.4;
    for (let i = 0; i < SPARKS; i++) {
      const slot = (index * SPARKS + i) * 3;
      const [x, y, z] = directions[i];
      position[slot] = burst.at[0] + x * spread;
      position[slot + 1] = burst.at[1] + y * spread - 2.6 * t * t;
      position[slot + 2] = burst.at[2] + z * spread;
      const twinkle = fade * (t > 0.5 && i % 3 === 0 ? 0.35 : 1);
      color[slot] = burst.color.r * twinkle;
      color[slot + 1] = burst.color.g * twinkle;
      color[slot + 2] = burst.color.b * twinkle;
    }
  }

  return {
    /** Tính lại màu trời và pháo hoa. fires: có bắn pháo hoa không; calm: chỉ hiện một khung đứng yên. Trả về true khi pháo hoa đang bay. */
    step(seconds, amount, { fires = false, calm = false } = {}) {
      const upper = Math.max(1, SKY.findIndex(([at]) => at >= amount));
      const [[low, from], [high, to]] = [SKY[upper - 1], SKY[upper]];
      sky.lerpColors(from, to, Math.min(1, Math.max(0, (amount - low) / (high - low))));
      scene.fog.color.copy(sky);
      const dark = Math.max(0, (amount - 0.25) / 0.75);
      air.color.lerpColors(DAY.air, NIGHT.air, dark * 0.8);
      sun.color.lerpColors(DAY.sun, NIGHT.sun, dark);
      for (const { material, day } of soil) material.color.copy(day).lerp(sky, Math.min(0.94, amount / 0.6)).multiplyScalar(1 - dark * 0.12);
      air.intensity = base.air * (1 - dark * 0.45);
      sun.intensity = base.sun * (1 - dark * 0.72);
      town.visible = amount > 0.34;
      show.visible = fires && amount > 0.7;
      if (!show.visible) return false;
      show.material.opacity = Math.min(1, (amount - 0.7) / 0.2);
      bursts.forEach((burst, index) => {
        if (calm) burst.age = burst.life * (0.18 + index * 0.06);
        else burst.age += seconds;
        if (burst.age > burst.life) {
          aimBurst(burst);
          burst.age = -0.2;
        }
        drawBurst(burst, index);
      });
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
      return !calm;
    },
  };
}

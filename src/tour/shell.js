// Vỏ nhà: ẩn hiện từng tầng, hạ bức tường che tầm nhìn, đậy và mở trần, hai tầng trên chỉ hiện mờ. Không biết gì về nút bấm.
import { createGlide } from "./motion.js";
import { FH, OPEN_FLOORS } from "./plan.js";

const LOW_WALL = 0.045; // tường hạ xuống vẫn chừa một gờ thấp, để còn thấy hình căn phòng
const FACING = { left: [-1, 0], right: [1, 0], back: [0, -1], front: [0, 1] };

/** Làm tan dần cả khối theo amount.value (1 là hiện đủ). Dùng hạt mịn thay cho trong suốt, nên không bị lộn lớp trước sau. */
export function makeFadable(root, amount, apart = new Set()) {
  const copies = new Map();
  const copy = (material) => {
    if (!copies.has(material)) {
      const own = material.clone();
      own.onBeforeCompile = (shader) => {
        shader.uniforms.shown = amount;
        shader.fragmentShader = `uniform float shown;\n${shader.fragmentShader}`.replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
          if (fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= shown) discard;`,
        );
      };
      copies.set(material, own);
    }
    return copies.get(material);
  };
  (function visit(part) {
    if (apart.has(part)) return;
    if (part.isMesh) part.material = Array.isArray(part.material) ? part.material.map(copy) : copy(part.material);
    part.children.forEach(visit);
  })(root);
}

export function createShell({ floors, items, walls, fronts, roof, ghost, lights }) {
  const storeys = floors.map((group, index) => ({ group, index, glide: createGlide(1), amount: { value: 1 }, value: 1 }));
  const top = { group: roof, glide: createGlide(1), amount: { value: 1 } };
  const sheets = walls.map((wall) => ({ ...wall, glide: createGlide(1), maps: [wall.mesh.material].flat().map(({ map }) => map).filter(Boolean).map((map) => ({ map, full: map.repeat.y })) }));
  const faces = fronts.map((group, floor) => ({ group, floor, glide: createGlide(1), amount: { value: 1 } }));
  const things = items.map((item) => ({ item, amount: { value: 1 } }));

  const apart = new Set([...items, ...fronts]);
  storeys.forEach(({ group, amount }) => makeFadable(group, amount, apart));
  faces.forEach(({ group, amount }) => makeFadable(group, amount));
  things.forEach(({ item, amount }) => makeFadable(item, amount));
  makeFadable(roof, top.amount);
  roof.position.y = OPEN_FLOORS * FH;
  const mist = { glide: createGlide(1), parts: [] };
  ghost.traverse(({ material }) => material && mist.parts.push({ material, full: material.opacity }));

  // cut: các tầng cao hơn số này đã tan đi, số lẻ là đang tan dở. inside: máy quay đứng trong nhà, tường, trần và mặt tiền hiện đủ. lid: đậy trần dù đứng ngoài.
  // ghost: có hiện hình mờ của tầng 3, tầng 4 không. glow: đèn trong nhà sáng thêm khi trời tối.
  const settings = { closed: true, shown: [true, true, true, true], walls: "auto", openFront: false, inside: false, lid: false, ghost: true, glow: 0, cut: OPEN_FLOORS };
  let lastCut = OPEN_FLOORS;
  const lowered = { left: false, right: false, back: false, front: false };

  /** Bức tường nào đang chắn giữa máy quay và căn phòng. Có khoảng đệm để không bật tắt liên tục ở góc giao. */
  function look(theta, phi) {
    const reach = Math.sin(phi);
    for (const [side, [x, z]] of Object.entries(FACING)) {
      const toward = (x * Math.sin(theta) + z * Math.cos(theta)) * reach;
      lowered[side] = toward > (lowered[side] ? 0.1 : 0.24);
    }
  }
  const wallUp = (side) => {
    if (settings.closed || settings.inside || settings.walls === "all") return true;
    return settings.walls === "auto" && !lowered[side];
  };
  function frontUp() {
    if (settings.closed || settings.inside || settings.walls === "all") return true;
    if (settings.walls === "none") return false;
    return !(settings.openFront && lowered.front);
  }

  return {
    settings,
    /** Tính lại một khung hình. Trả về true khi còn gì đang chuyển động. calm: bỏ qua hiệu ứng. */
    step(now, { theta, phi, calm }) {
      look(theta, phi);
      const pace = (delay, duration) => (calm ? { duration: 0 } : { delay, duration });
      let moving = settings.cut !== lastCut;
      lastCut = settings.cut;
      for (const storey of storeys) {
        const { group, index, glide, amount } = storey;
        const shown = index < OPEN_FLOORS && (settings.closed || settings.shown[index]);
        glide.to(shown ? 1 : 0, now, pace(shown ? index * 70 : (3 - index) * 70, 750));
        moving = glide.step(now) || moving;
        storey.value = glide.value * (settings.closed ? 1 : Math.min(1, Math.max(0, settings.cut - index)));
        amount.value = storey.value;
        group.position.y = index * FH + (1 - storey.value) * 1.8;
        group.visible = storey.value > 0.004;
      }
      const covered = settings.closed || settings.inside || settings.lid || (settings.walls === "all" && settings.shown[OPEN_FLOORS - 1] && settings.cut > OPEN_FLOORS - 0.5);
      top.glide.to(covered ? 1 : 0, now, pace(0, 900));
      moving = top.glide.step(now) || moving;
      top.amount.value = top.glide.value;
      roof.position.y = OPEN_FLOORS * FH + (1 - top.glide.value) * 2.6;
      roof.visible = top.glide.value > 0.004;
      mist.glide.to(settings.ghost ? 1 : 0, now, pace(0, 700));
      moving = mist.glide.step(now) || moving;
      ghost.visible = mist.glide.value > 0.004;
      for (const { material, full } of mist.parts) material.opacity = full * mist.glide.value * (1 - settings.glow * 0.8);

      for (const { mesh, side, floor, glide, maps } of sheets) {
        glide.to(wallUp(side) ? 1 : 0, now, pace(floor * 80, 800));
        moving = glide.step(now) || moving;
        const height = LOW_WALL + (1 - LOW_WALL) * glide.value;
        mesh.scale.y = height;
        // Gạch và gỗ giữ nguyên cỡ, chỉ bớt hàng, nên nhìn như bức tường lún xuống sàn.
        for (const { map, full } of maps) map.repeat.y = full * height;
      }
      for (const { group, floor, glide, amount } of faces) {
        glide.to(frontUp() ? 1 : 0, now, pace(floor * 60, 700));
        moving = glide.step(now) || moving;
        amount.value = glide.value * storeys[floor].value;
        group.visible = amount.value > 0.004;
      }
      for (const { item, amount } of things) {
        const { hung } = item.userData.item;
        const floor = floors.indexOf(item.parent); // robot đi sang tầng khác thì ẩn hiện theo tầng đó
        if (floor < 0) continue;
        const wall = hung && sheets.find((sheet) => sheet.floor === floor && sheet.side === (Math.abs(item.rotation.y) < 0.1 ? "back" : item.position.x < 0 ? "left" : "right"));
        // Đồ treo tường tan đi trước khi tường kịp lún, và chỉ hiện lại khi tường đã đứng lên.
        const held = wall ? Math.max(0, wall.glide.value * 2 - 1) : 1;
        amount.value = storeys[floor].value * held;
        item.visible = amount.value > 0.004;
      }
      for (const { light, floor, power } of lights) light.intensity = power * storeys[floor].value * (1 + settings.glow * 0.35);
      return moving;
    },
  };
}

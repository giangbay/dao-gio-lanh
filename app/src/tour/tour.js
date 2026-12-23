// Mở mô hình 3D trong một khung của trang: máy quay, cử chỉ và vòng vẽ.
// File này kéo theo three, nên chỉ được tải bằng import() khi khách bấm "Xem 3D".
import * as THREE from "three";
import { buildShop } from "./building.js";
import { createFurniture } from "./furniture.js";
import { TOUR_VIEWS, viewRadius } from "./floors.js";
import { mergeStill } from "./merge.js";

const NEAREST = 4;
const FARTHEST = 45;
const STEEPEST = 0.25; // nhìn gần như từ trên xuống
const FLATTEST = 1.52; // nhìn ngang
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const findView = (id) => TOUR_VIEWS.find((view) => view.id === id) ?? TOUR_VIEWS[0];

/** Chữ trên biển được vẽ một lần, nên chờ phông của website trước. Phông tới chậm thì dùng phông có sẵn. */
function waitForFonts() {
  const fonts = [
    document.fonts.load('700 78px "Bricolage Grotesque Variable"', "Café 448 Tây Sơn"),
    document.fonts.load('700 78px "Hanken Grotesk Variable"', "KHU ĐÓNG HÀNG ĐI NGA"),
  ];
  return Promise.race([Promise.allSettled(fonts), new Promise((done) => setTimeout(done, 1500))]);
}

/**
 * Dựng mô hình vào container. Báo lỗi nếu máy không có WebGL.
 * onLost: trình duyệt thu hồi bộ vẽ (máy thiếu bộ nhớ), khung này không dùng được nữa.
 * onSay: câu báo ngắn cho người xem. onFurniture: món đang chọn, số món đã xoá, đã khoá hết chưa.
 */
export async function startTour({ container, viewId = "all", label, onLost, onSay = () => {}, onFurniture = () => {} }) {
  await waitForFonts();
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", label);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  // Căn nhà đứng yên: chỉ tính lại bóng đổ khi cửa mở hay đồ đạc dời chỗ.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcfe3ec);
  scene.fog = new THREE.Fog(0xcfe3ec, 70, 220);
  const { floors, doors, items, leftWall, roof } = buildShop(scene);
  items.forEach((item) => mergeStill(item));
  mergeStill(scene, [...doors, ...items]);
  let storage = null;
  try {
    storage = window.localStorage;
  } catch {
    // Trình duyệt chặn lưu trữ: vẫn sắp xếp được, chỉ không nhớ cho lần sau.
  }
  const furniture = createFurniture({ floors, items, storage, say: onSay });
  const frameBox = new THREE.BoxHelper(new THREE.Group(), 0xffb020);
  frameBox.visible = false;
  scene.add(frameBox);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  // now: chỗ máy quay đang đứng; goal: chỗ nó đang đi tới.
  let view = findView(viewId);
  const now = { height: view.target[1], radius: view.radius, theta: view.theta, phi: view.phi };
  const goal = { ...now };
  const openDoors = new Set();
  let frame = 0;
  let lastTime = 0;
  let onScreen = true;
  let full = false;
  let auto = false;
  let editing = false;

  function ease(from, to, amount) {
    return Math.abs(to - from) < 0.0008 ? to : from + (to - from) * amount;
  }

  function draw(time) {
    frame = 0;
    const elapsed = lastTime ? Math.min(time - lastTime, 60) : 16;
    const amount = calm.matches ? 1 : 1 - Math.exp(-elapsed / 130);
    lastTime = time;
    let moving = false;
    if (auto && pointers.size === 0) {
      goal.theta += elapsed * 0.00018;
      now.theta += elapsed * 0.00018;
      moving = true;
    }
    for (const item of items) {
      if (item.position.y === 0) continue;
      item.position.y = ease(item.position.y, 0, amount);
      renderer.shadowMap.needsUpdate = true;
      moving = true;
    }
    if (frameBox.visible) frameBox.setFromObject(furniture.selected());
    for (const key of Object.keys(goal)) {
      now[key] = ease(now[key], goal[key], amount);
      if (now[key] !== goal[key]) moving = true;
    }
    for (const door of doors) {
      const { key, open } = door.userData.door;
      const angle = openDoors.has(key) ? open : 0;
      if (door.rotation.y === angle) continue;
      door.rotation.y = ease(door.rotation.y, angle, amount);
      renderer.shadowMap.needsUpdate = true;
      moving = true;
    }
    const flat = now.radius * Math.sin(now.phi);
    camera.position.set(flat * Math.sin(now.theta), now.height + now.radius * Math.cos(now.phi), flat * Math.cos(now.theta));
    camera.lookAt(0, now.height, 0);
    renderer.render(scene, camera);
    if (moving) requestDraw();
    else lastTime = 0;
  }

  /** Chỉ vẽ khi có gì đổi và khung đang ở trên màn hình, để máy không nóng. */
  function requestDraw() {
    if (frame || !onScreen || document.hidden) return;
    frame = requestAnimationFrame(draw);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    const before = viewRadius(view, camera.aspect);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const scale = viewRadius(view, camera.aspect) / before;
    now.radius *= scale;
    goal.radius *= scale;
    requestDraw();
  }

  function zoom(factor) {
    goal.radius = clamp(goal.radius * factor, NEAREST, FARTHEST);
    requestDraw();
  }
  function turn(angle) {
    goal.theta += angle;
    requestDraw();
  }
  function tilt(angle) {
    goal.phi = clamp(goal.phi + angle, STEEPEST, FLATTEST);
    requestDraw();
  }
  function show(id) {
    view = findView(id);
    // Đi đường vòng ngắn nhất về góc nhìn đã định, dù khách đã xoay mấy vòng.
    const turns = Math.round((now.theta - view.theta) / (2 * Math.PI));
    Object.assign(goal, {
      height: view.target[1],
      radius: viewRadius(view, camera.aspect),
      theta: view.theta + turns * 2 * Math.PI,
      phi: view.phi,
    });
    requestDraw();
  }

  // ---------- sắp xếp đồ ----------
  function furnitureChanged() {
    const state = furniture.state();
    frameBox.visible = Boolean(state.selected);
    if (state.selected) frameBox.material.color.set(state.selected.locked ? 0xd64545 : 0xffb020);
    renderer.shadowMap.needsUpdate = true;
    requestDraw();
    onFurniture(state);
  }
  function choose(item) {
    furniture.select(item);
    furnitureChanged();
  }
  const act = (name) => (...values) => {
    furniture[name](...values);
    if (!editing) furniture.select(null);
    furnitureChanged();
  };

  // ---------- cử chỉ ----------
  const pointers = new Map();
  let travelled = 0;
  let pinch = 0;
  let grabbed = null; // món đồ đang kéo, cùng chỗ bắt đầu
  let pressed = null; // món đồ dưới ngón tay lúc chạm xuống
  let hinted = false;
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const ray = new THREE.Raycaster();
  /** Khối đầu tiên dưới con trỏ, bỏ qua kính. */
  function objectAt(event) {
    const box = canvas.getBoundingClientRect();
    const spot = new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    ray.setFromCamera(spot, camera);
    return ray.intersectObjects(scene.children, true).find(({ object }) => object.isMesh && !object.userData.seeThrough)?.object;
  }
  function findUp(object, key) {
    for (let part = object; part; part = part.parent) if (part.userData[key]) return part;
    return null;
  }

  function pressDown(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    if (pointers.size === 2) {
      pinch = spread();
      dropItem();
    }
    if (pointers.size !== 1) return;
    travelled = 0;
    hinted = false;
    pressed = full ? findUp(objectAt(event), "item") : null;
    if (!editing || !pressed) return;
    choose(pressed);
    if (pressed.userData.item.locked) return;
    const away = camera.position.distanceTo(pressed.getWorldPosition(new THREE.Vector3()));
    grabbed = {
      item: pressed,
      x: pressed.position.x,
      z: pressed.position.z,
      fromX: event.clientX,
      fromY: event.clientY,
      scale: (2 * away * Math.tan((camera.fov * Math.PI) / 360)) / canvas.clientHeight,
    };
  }
  function dropItem() {
    if (grabbed && travelled >= 6) furniture.save();
    grabbed = null;
  }
  function dragItem(event) {
    const across = (event.clientX - grabbed.fromX) * grabbed.scale;
    // Nhìn càng ngang thì cùng một quãng tay phải dời đồ càng sâu vào trong.
    const deep = ((grabbed.fromY - event.clientY) * grabbed.scale) / Math.max(Math.cos(now.phi), 0.4);
    const sin = Math.sin(now.theta);
    const cos = Math.cos(now.theta);
    furniture.moveTo(grabbed.item, grabbed.x + cos * across - sin * deep, grabbed.z - sin * across - cos * deep);
    renderer.shadowMap.needsUpdate = true;
    requestDraw();
  }
  function move(event) {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    travelled += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 2) {
      const next = spread();
      if (pinch && next) zoom(pinch / next);
      pinch = next;
      return;
    }
    if (pointers.size > 2) return;
    if (grabbed) {
      if (travelled >= 6) dragItem(event);
      return;
    }
    if (pressed && travelled > 12 && !hinted) {
      hinted = true;
      if (editing) onSay('Đồ vật đang khoá. Bấm "Mở khoá" để dời.');
    }
    goal.theta -= dx * 0.006;
    goal.phi = clamp(goal.phi - dy * 0.005, STEEPEST, FLATTEST);
    now.theta = goal.theta;
    now.phi = goal.phi;
    requestDraw();
  }
  function release(event) {
    if (!pointers.delete(event.pointerId)) return;
    dropItem();
    if (event.type === "pointerup" && pointers.size === 0 && travelled < 6 && !(editing && pressed)) tap(event);
    if (auto) requestDraw();
  }
  function tap(event) {
    const door = findUp(objectAt(event), "door");
    if (!door) {
      if (editing) choose(null);
      return;
    }
    const { key } = door.userData.door;
    if (!openDoors.delete(key)) openDoors.add(key);
    onSay(`${key === "wc" ? "Cửa nhà vệ sinh" : "Cửa chính"}: ${openDoors.has(key) ? "đã mở" : "đã đóng"}`);
    requestDraw();
  }
  // Trong trang, lăn chuột vẫn cuộn trang; chụm trên bàn di chuột gửi tới đây kèm ctrlKey. Toàn màn hình thì lăn là phóng.
  function wheel(event) {
    if (!full && !event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const amount = event.deltaY || event.deltaX;
    if (editing && event.shiftKey) act("rotate")(clamp(amount, -60, 60) * 0.003);
    else zoom(Math.exp(clamp(amount, -100, 100) * (event.ctrlKey ? 0.006 : 0.0015)));
  }

  const stop = new AbortController();
  const listen = (target, name, handler, options) => target.addEventListener(name, handler, { ...options, signal: stop.signal });
  listen(canvas, "pointerdown", pressDown);
  listen(canvas, "pointermove", move);
  listen(canvas, "pointerup", release);
  listen(canvas, "pointercancel", release);
  listen(canvas, "wheel", wheel, { passive: false });
  listen(document, "visibilitychange", requestDraw);
  listen(canvas, "webglcontextlost", () => onLost?.());

  container.append(canvas);
  camera.aspect = container.clientWidth / Math.max(container.clientHeight, 1);
  now.radius = goal.radius = viewRadius(view, camera.aspect);
  resize();
  const sizes = new ResizeObserver(resize);
  sizes.observe(container);
  const sight = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    requestDraw();
  });
  sight.observe(container);

  function destroy() {
    stop.abort();
    sizes.disconnect();
    sight.disconnect();
    cancelAnimationFrame(frame);
    onScreen = false;
    const clear = (object) => {
      object.geometry?.dispose();
      for (const material of [object.material ?? []].flat()) {
        material.map?.dispose();
        material.dispose();
      }
    };
    // Tường, mái và đồ đã xoá có thể đang ở ngoài scene.
    [scene, leftWall, roof, ...items].forEach((part) => part.traverse(clear));
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }

  const setShown = (part) => (shown) => {
    if (shown) scene.add(part);
    else scene.remove(part);
    renderer.shadowMap.needsUpdate = true;
    requestDraw();
  };

  furnitureChanged();
  return {
    show,
    turn,
    tilt,
    zoom,
    destroy,
    setFull(value) {
      full = value;
    },
    setAuto(value) {
      auto = value;
      requestDraw();
    },
    setWall: setShown(leftWall),
    setRoof: setShown(roof),
    setEditing(value) {
      editing = value;
      grabbed = null;
      choose(null);
    },
    furniture: Object.fromEntries(["rotate", "changeFloor", "toggleLock", "remove", "restore", "toggleLockAll", "reset"].map((name) => [name, act(name)])),
  };
}

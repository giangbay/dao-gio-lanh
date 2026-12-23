// Mở mô hình 3D trong một khung của trang: máy quay, cử chỉ và vòng vẽ.
// File này kéo theo three, nên chỉ được tải bằng import() khi khách bấm "Xem 3D".
import * as THREE from "three";
import { buildShop } from "./building.js";
import { TOUR_VIEWS, viewRadius } from "./floors.js";
import { mergeStill } from "./merge.js";

const NEAREST = 4;
const FARTHEST = 45;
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
 */
export async function startTour({ container, viewId = "all", label, onLost }) {
  await waitForFonts();
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", label);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  // Căn nhà đứng yên: chỉ tính lại bóng đổ khi cửa mở, đóng.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcfe3ec);
  scene.fog = new THREE.Fog(0xcfe3ec, 70, 220);
  const { doors } = buildShop(scene);
  mergeStill(scene, doors);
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

  function ease(from, to, amount) {
    return Math.abs(to - from) < 0.0008 ? to : from + (to - from) * amount;
  }

  function draw(time) {
    frame = 0;
    const elapsed = lastTime ? Math.min(time - lastTime, 60) : 16;
    const amount = calm.matches ? 1 : 1 - Math.exp(-elapsed / 130);
    lastTime = time;
    let moving = false;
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

  // ---------- cử chỉ ----------
  const pointers = new Map();
  let travelled = 0;
  let pinch = 0;
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  function pressDown(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    if (pointers.size === 1) travelled = 0;
    if (pointers.size === 2) pinch = spread();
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
    goal.theta -= dx * 0.006;
    goal.phi = clamp(goal.phi - dy * 0.005, 0.25, 1.52);
    now.theta = goal.theta;
    now.phi = goal.phi;
    requestDraw();
  }
  function release(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (event.type === "pointerup" && pointers.size === 0 && travelled < 6) tapDoor(event);
  }
  const ray = new THREE.Raycaster();
  function tapDoor(event) {
    const box = canvas.getBoundingClientRect();
    const spot = new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    ray.setFromCamera(spot, camera);
    const hit = ray.intersectObjects(scene.children, true).find(({ object }) => !object.userData.seeThrough);
    for (let part = hit?.object; part; part = part.parent) {
      const key = part.userData.door?.key;
      if (!key) continue;
      if (!openDoors.delete(key)) openDoors.add(key);
      requestDraw();
      return;
    }
  }
  // Lăn chuột vẫn cuộn trang. Chụm trên bàn di chuột gửi tới đây kèm ctrlKey.
  function wheel(event) {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    zoom(Math.exp(clamp(event.deltaY, -60, 60) * 0.006));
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
    scene.traverse((object) => {
      object.geometry?.dispose();
      for (const material of [object.material ?? []].flat()) {
        material.map?.dispose();
        material.dispose();
      }
    });
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }

  return { show, turn, zoom, destroy };
}

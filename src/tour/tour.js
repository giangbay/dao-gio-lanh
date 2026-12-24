// Mở mô hình 3D trong một khung của trang: máy quay, cử chỉ, đi dạo, robot và vòng vẽ.
// File này kéo theo three, nên chỉ được tải bằng import() khi khách cuộn tới gần mục 3D.
import * as THREE from "three";
import { buildShop } from "./building.js";
import { farAway, fromSide, intoFloor, SIDES, wholeHouse } from "./floors.js";
import { createFurniture } from "./furniture.js";
import { INTRO_SCENES } from "./intro.js";
import { DEEPEST, entryOf, floorAt, HIGHEST, poseAt, stopAt } from "./journey.js";
import { mergeStill } from "./merge.js";
import { createFollower } from "./motion.js";
import { createNav, SPOTS, stairEnds } from "./nav.js";
import { createNight } from "./night.js";
import { FH, OPEN_FLOORS } from "./plan.js";
import { isFestive } from "./season.js";
import { createShell } from "./shell.js";
import { createVisitor, footShadow } from "./visitor.js";
import { createWalker } from "./walker.js";

const NEAREST = 3;
const FARTHEST = 60;
const STEEPEST = 0.03; // nhìn từ trên xuống
const FLATTEST = 1.56; // nhìn ngang
const PINCH_POWER = 1.6; // chụm một lần là đi được một hai góc
const EVENING = 0.52; // nhìn cả một tầng thì trời nhá nhem, đèn trang trí lên rõ
const TALK_GAP = 0.85; // robot dừng cách khách chừng này
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** Chữ trên biển được vẽ một lần, nên chờ phông của website trước. Phông tới chậm thì dùng phông có sẵn. */
function waitForFonts() {
  const fonts = [
    document.fonts.load('700 78px "Bricolage Grotesque Variable"', "Café 448 Tây Sơn"),
    document.fonts.load('800 78px "Be Vietnam Pro"', "2027 Chúc mừng năm mới"),
  ];
  return Promise.race([Promise.allSettled(fonts), new Promise((done) => setTimeout(done, 1500))]);
}

/**
 * Dựng mô hình vào container. Báo lỗi nếu máy không có WebGL.
 * onLost: trình duyệt thu hồi bộ vẽ, khung này không dùng được nữa.
 * onSay: câu báo ngắn. onFurniture: tình trạng đồ đạc. onChange: tầng đang hiện, mặt đang nhìn, chế độ.
 * onIntro(line): màn chào đang ở câu nào, -1 là chưa nói hoặc đã xong.
 * onWalk: tình hình khi đi dạo. onRobotAt(x, y, visible): vị trí đầu robot trên khung, gọi mỗi khung hình.
 */
export async function startTour({ container, label, onLost, onSay, onFurniture, onChange, onWalk, onRobotAt, onIntro }) {
  await waitForFonts();
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", label);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  let sharpness = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(sharpness);
  // Nén vùng quá sáng: dưới đèn ấm thì sàn và thảm vẫn giữ màu, không cháy thành mảng.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true;
  // Chỉ tính lại bóng đổ khi cửa, tường hay đồ đạc dời chỗ.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  const festive = isFestive();
  const { floors, doors, items, walls, fronts, roof, ghost, lights, air, sun, ground } = buildShop(scene, { festive });
  const night = createNight({ scene, air, sun, ground });
  scene.add(roof, ghost);
  const robotBody = items.find((item) => item.userData.item.name === "Robot");
  robotBody.traverse((part) => (part.castShadow = false));
  robotBody.add(footShadow(0.34));
  items.forEach((item) => mergeStill(item));
  fronts.forEach((front) => mergeStill(front, doors));
  floors.forEach((floor) => mergeStill(floor, [...items, ...fronts, ...doors]));
  mergeStill(scene, [...floors, roof, ghost, ...ground]);
  mergeStill(roof);
  const shell = createShell({ floors, items, walls, fronts, roof, ghost, lights });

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
  let aspect = 1.6;
  let pose = farAway; // góc nhìn đang giữ, để tính lại khi khung đổi cỡ
  const eye = createFollower({ ...pose(aspect), shiftX: 0, shiftY: 0, cut: OPEN_FLOORS, fov: 40, night: 0, depth: 0, yaw: 0, pitch: 0, join: 0 });
  let lag = 0.45;
  let room = 1; // phần chiều cao khung không bị nút che

  const status = { mode: "look", open: false, focus: null, side: null, auto: false };
  const openDoors = new Set();
  let travelling = false; // đang đi trên đường tham quan (journey.js), không phải tự xoay quanh nhà
  let lastStop = 0;
  let leftFrom = null; // góc nhìn lúc vừa rời để vào đường tham quan, hoà dần sang cho êm
  let engaged = false; // khách đang ở trong phần 3D: con lăn để phóng, không cuộn trang
  let holdsWheel = false;
  let lastWheel = 0;
  let frame = 0;
  let lastTime = 0;
  let onScreen = true;

  /** Tầng nào đang thấy được: tính cả tầng khách tự ẩn lẫn tầng đã bay qua. */
  const visibleFloors = () => shell.settings.shown.map((value, index) => value && index < OPEN_FLOORS && index < Math.round(eye.goal.cut));
  const announce = () => onChange({ ...status, stop: stopAt(eye.goal.depth), travelling, festive, shown: visibleFloors(), walls: shell.settings.walls });

  // ---------- máy quay ----------
  function aim(next, seconds = 0.45, dusk = 0) {
    pose = next;
    travelling = false;
    Object.assign(shell.settings, { inside: false, lid: false });
    const target = next(aspect);
    // Đi vòng ngắn nhất tới hướng mới, dù khách đã xoay mấy vòng.
    const turns = Math.round((eye.now.theta - target.theta) / (2 * Math.PI));
    Object.assign(eye.goal, target, { theta: target.theta + turns * 2 * Math.PI, radius: target.radius / room, fov: 40, night: dusk, yaw: 0, pitch: 0 });
    lag = seconds;
    requestDraw();
  }
  /** factor nhỏ hơn 1 là lại gần. Đang xem quán thì lại gần là đi tiếp trên đường tham quan; đang nhìn một mặt, đi dạo hay xếp đồ thì chỉ đổi khoảng cách. */
  function zoom(factor, seconds = 0.3) {
    if (status.mode === "look" && !status.side) moveAlong(-Math.log(factor) * PINCH_POWER, seconds);
    else {
      eye.goal.radius = clamp(eye.goal.radius * factor, NEAREST, FARTHEST);
      lag = seconds;
      requestDraw();
    }
  }
  /** Từ góc nhìn tự do vào đường tham quan ở độ sâu start, hoà dần cho êm. */
  function joinPath(start) {
    const { x, y, z, radius, theta, phi, fov, night: dusk } = eye.now;
    leftFrom = { x, y, z, radius, theta, phi, fov, night: dusk };
    Object.assign(eye.now, { join: 1, depth: start, yaw: 0, pitch: 0 });
    Object.assign(eye.goal, { join: 0, depth: start, yaw: 0, pitch: 0, cut: OPEN_FLOORS });
    travelling = true;
    Object.assign(status, { side: null, auto: false });
    Object.assign(shell.settings, { openFront: false, ghost: true });
    showOnly([true, true, true, true]);
  }
  function setDepth(depth, seconds) {
    eye.goal.depth = clamp(depth, HIGHEST, DEEPEST);
    lag = seconds;
    const stop = stopAt(eye.goal.depth);
    status.focus = floorAt(eye.goal.depth);
    if (stop > 0) openDoors.add("main");
    if (stop !== lastStop) announce();
    lastStop = stop;
    requestDraw();
  }
  /** Đi tới hay lùi lại một đoạn trên đường tham quan. */
  function moveAlong(change, seconds) {
    if (!travelling) {
      if (change <= 0 && eye.goal.depth <= HIGHEST) return;
      // Đứng nhìn cả một tầng thì vào góc đầu tiên của tầng đó.
      joinPath(status.focus ? entryOf(status.focus) - 0.5 : eye.goal.depth);
      lastStop = -1;
    }
    // Đi tiếp thì mắt quay dần về hướng chính của góc sắp tới.
    const back = Math.exp(-2.2 * Math.abs(change));
    eye.goal.yaw *= back;
    eye.goal.pitch *= back;
    setDepth(eye.goal.depth + change, seconds);
  }
  /** Sang một góc: gần thì bay dọc đường, xa thì hoà thẳng sang cho khỏi lướt qua cả quán. */
  function goTo(stop) {
    const next = clamp(stop, 0, DEEPEST);
    if (next === 0) {
      showAll();
      return;
    }
    const from = travelling || !status.focus ? eye.goal.depth : entryOf(status.focus);
    if (!travelling || Math.abs(next - from) > 2.2) joinPath(!status.focus && next === 1 ? 0 : next - Math.sign(next - from || 1) * 0.5);
    Object.assign(eye.goal, { yaw: 0, pitch: 0 });
    lastStop = -1;
    setDepth(next, 1.05);
  }
  /** Mũi tên và phím trái, phải. Đang nhìn cả một tầng thì đi tới là vào góc đầu tiên của tầng, lùi là ra xem cả căn nhà. */
  function step(way) {
    if (!travelling && status.focus) goTo(way > 0 ? entryOf(status.focus) : 0);
    else goTo(stopAt(eye.goal.depth) + way);
  }
  /** Máy quay đang ở trên đường tham quan: tính thẳng từ độ sâu, cộng phần khách tự ngó quanh. */
  function ride() {
    const { depth, yaw, pitch, join } = eye.now;
    const on = poseAt(depth, aspect);
    shell.settings.inside = on.inside && join < 0.5;
    shell.settings.lid = depth > DEEPEST - 1;
    const flat = on.radius * Math.sin(on.phi);
    const spot = [on.x + flat * Math.sin(on.theta), on.y + on.radius * Math.cos(on.phi), on.z + flat * Math.cos(on.theta)];
    let { theta } = on;
    let phi = clamp(on.phi, 0.05, 3);
    if (on.inside) {
      // Trong nhà: đứng yên một chỗ mà ngó quanh.
      theta += yaw;
      phi = clamp(phi + pitch, 0.7, 2.3);
      const reach = on.radius * Math.sin(phi);
      Object.assign(on, { x: spot[0] - reach * Math.sin(theta), y: spot[1] - on.radius * Math.cos(phi), z: spot[2] - reach * Math.cos(theta) });
    } else {
      // Ngoài nhà: đi vòng quanh căn nhà.
      theta -= yaw;
      phi = clamp(phi - pitch, 0.2, Math.max(1.5, on.phi));
    }
    theta += Math.round((eye.now.theta - theta) / (2 * Math.PI)) * 2 * Math.PI;
    const place = { x: on.x, y: on.y, z: on.z, radius: on.radius, theta, phi, fov: on.fov, night: on.night };
    if (join > 0.001 && leftFrom) for (const key of Object.keys(place)) place[key] += (leftFrom[key] - place[key]) * join;
    Object.assign(eye.now, place);
    Object.assign(eye.goal, place);
    // Lùi về tới chỗ thấy cả căn nhà thì lại xoay tự do quanh nhà.
    if (eye.goal.depth === 0 && depth < 0.004 && join < 0.001 && Math.abs(yaw) < 0.01) {
      travelling = false;
      pose = wholeHouse;
      announce();
    }
  }
  function turn(angle) {
    if (travelling) eye.goal.yaw += angle;
    else eye.goal.theta += angle;
    lag = 0.25;
    requestDraw();
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    const before = pose(aspect).radius;
    aspect = width / height;
    renderer.setSize(width, height, false);
    camera.aspect = aspect;
    if (!travelling) {
      const scale = pose(aspect).radius / before;
      eye.goal.radius *= scale;
      eye.now.radius *= scale;
    }
    requestDraw();
  }

  // ---------- tầng, tường, năm mặt ----------
  function showOnly(shown) {
    shell.settings.shown = shown;
    renderer.shadowMap.needsUpdate = true;
    requestDraw();
  }
  function showAll() {
    Object.assign(status, { focus: null, side: null });
    Object.assign(eye.goal, { cut: OPEN_FLOORS, depth: 0 });
    Object.assign(shell.settings, { openFront: false, ghost: true });
    showOnly([true, true, true, true]);
    aim(wholeHouse, 0.6);
    announce();
  }
  function showFloor(id) {
    if (id > OPEN_FLOORS) return;
    Object.assign(status, { focus: id, side: null });
    // Tầng trên tan đi; hình mờ của tầng 3, tầng 4 cũng cất đi cho thoáng.
    Object.assign(eye.goal, { cut: id, depth: entryOf(id) });
    Object.assign(shell.settings, { openFront: true, ghost: false });
    showOnly([true, true, true, true]);
    aim((ratio) => intoFloor(id, ratio), 0.6, EVENING);
    announce();
  }
  function toggleFloor(id) {
    if (id > OPEN_FLOORS) return;
    if (travelling) showAll();
    const shown = visibleFloors().map((value, index) => (index === id - 1 ? !value : value));
    status.focus = null;
    eye.goal.cut = OPEN_FLOORS;
    showOnly(shown);
    announce();
  }
  function showSide(id) {
    const side = SIDES.find((item) => item.id === id);
    const visible = visibleFloors().map((value, index) => value && index).filter((index) => index !== false);
    const low = visible.length ? visible[0] * FH : 0;
    const high = visible.length ? (visible.at(-1) + 1) * FH : OPEN_FLOORS * FH;
    Object.assign(status, { side: id, focus: null });
    eye.goal.depth = 0;
    Object.assign(shell.settings, { openFront: false, ghost: id !== "top" });
    aim((ratio) => fromSide(side, ratio, low, high), 0.55, id === "top" ? EVENING : 0);
    announce();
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
    if (status.mode !== "edit") furniture.select(null);
    furnitureChanged();
  };

  // ---------- đi dạo ----------
  const nav = createNav(items);
  const visitor = createVisitor();
  const me = createWalker({ body: visitor.body, floors, nav, speed: 1.9, at: SPOTS.door });
  visitor.body.parent.remove(visitor.body); // chỉ xuất hiện khi khách bấm Đi dạo
  const mark = new THREE.Mesh(
    new THREE.RingGeometry(0.13, 0.19, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffc94d, transparent: true, opacity: 0.95, depthWrite: false }),
  );
  mark.userData.seeThrough = true;
  mark.visible = false;
  const steer = { x: 0, y: 0 };
  let robot = null; // { walker, home, state: "coming" | "here" | "leading" | "waiting", follow }
  let thinkAgain = 0;
  let lastWalk = "";

  const gapTo = (walker) => (walker.at.floor === me.at.floor ? Math.hypot(walker.at.x - me.at.x, walker.at.z - me.at.z) : Infinity);
  function tellWalk() {
    const ends = stairEnds(me.at.floor);
    const close = (end) => Boolean(end) && !me.onStairs() && Math.hypot(end.x - me.at.x, end.z - me.at.z) < 0.75;
    const news = {
      floor: me.at.floor + 1,
      up: close(ends.up),
      down: close(ends.down),
      robot: robot?.state ?? "away",
      following: Boolean(robot?.follow),
      nearRobot: Boolean(robot) && gapTo(robot.walker) < 1.3,
    };
    const key = JSON.stringify(news);
    if (key === lastWalk) return;
    lastWalk = key;
    onWalk(news);
  }
  function followMe(seconds = 0.35) {
    pose = (ratio) => ({ ...eye.goal, radius: ratio < 0.8 ? 7.4 : 6.2 });
    Object.assign(eye.goal, { x: me.at.x, y: me.at.floor * FH + me.at.y + 0.85, z: me.at.z });
    lag = seconds;
  }
  function startWalk() {
    if (status.mode === "walk") return;
    if (status.mode === "edit") setEditing(false);
    if (status.mode === "intro") endIntro();
    sendRobotHome(); // robot có thể còn đang trên đường về chỗ sau màn chào
    nav.refresh();
    const floor = status.focus ? status.focus - 1 : 0;
    travelling = false;
    Object.assign(eye.goal, { cut: OPEN_FLOORS, depth: 0, yaw: 0, pitch: 0, fov: 40, night: EVENING });
    Object.assign(shell.settings, { inside: false, lid: false, ghost: false });
    me.jump(floor === 0 ? SPOTS.door : SPOTS.sofa);
    visitor.body.rotation.y = Math.PI;
    Object.assign(status, { mode: "walk", focus: null, side: null, auto: false });
    shell.settings.openFront = true;
    const turns = Math.round((eye.now.theta + 0.55) / (2 * Math.PI));
    Object.assign(eye.goal, { theta: -0.55 + turns * 2 * Math.PI, phi: 0.9, radius: aspect < 0.8 ? 7.4 : 6.2 });
    followMe(0.6);
    lastWalk = "";
    announce();
    requestDraw();
  }
  function sendRobotHome() {
    if (!robot) return;
    const { home } = robot;
    if (home.parent) home.parent.add(robotBody);
    else robotBody.parent?.remove(robotBody);
    robotBody.position.copy(home.position);
    robotBody.rotation.y = home.turn;
    robot = null;
    onRobotAt(0, 0, false);
  }
  function endWalk() {
    if (status.mode !== "walk") return;
    sendRobotHome();
    visitor.body.parent?.remove(visitor.body);
    mark.visible = false;
    Object.assign(steer, { x: 0, y: 0 });
    status.mode = "look";
    showAll();
  }
  function callRobot() {
    startWalk();
    if (!robot) {
      const home = { parent: robotBody.parent, position: robotBody.position.clone(), turn: robotBody.rotation.y };
      const floor = Math.max(0, floors.indexOf(home.parent));
      robotBody.visible = true;
      robot = { home, follow: false, state: "coming", walker: createWalker({ body: robotBody, floors, nav, speed: 2.3, at: { floor, x: home.position.x, z: home.position.z } }) };
    }
    robot.state = "coming";
    if (!robot.walker.travel(me.at)) {
      // Đồ đạc chắn kín lối: hiện ra ngay bên cạnh còn hơn đứng im.
      robot.walker.jump({ floor: me.at.floor, x: me.at.x, z: me.at.z });
    }
    tellWalk();
    requestDraw();
  }
  function lead(name) {
    const spot = SPOTS[name];
    if (!robot || !me.travel(spot)) return false;
    robot.state = "leading";
    robot.walker.travel({ ...spot, x: spot.x + 0.45 });
    tellWalk();
    requestDraw();
    return true;
  }
  function takeStairs(step) {
    const floor = me.at.floor + step;
    const end = floor >= 0 && floor < OPEN_FLOORS && stairEnds(floor)[step > 0 ? "down" : "up"];
    if (!end || !me.travel({ floor, x: end.x, z: end.z })) return;
    requestDraw();
  }

  // ---------- màn chào ----------
  let sceneAt = -1; // đang ở cảnh nào của màn chào
  let sceneLeft = 0;
  function playScene(index) {
    const next = INTRO_SCENES[index];
    if (!next) {
      endIntro();
      return;
    }
    sceneAt = index;
    sceneLeft = next.time;
    aim(next.pose, next.lag, 0.3);
    if (next.opensDoor) {
      openDoors.add("main");
      robot.walker.travel(SPOTS.door);
    }
    onIntro(next.line ?? -1);
  }
  function startIntro() {
    if (status.mode !== "look") return;
    sendRobotHome();
    nav.refresh();
    const home = { parent: robotBody.parent, position: robotBody.position.clone(), turn: robotBody.rotation.y };
    robot = { home, follow: false, state: "greeting", walker: createWalker({ body: robotBody, floors, nav, speed: 1.5, at: { floor: Math.max(0, floors.indexOf(home.parent)), x: home.position.x, z: home.position.z } }) };
    Object.assign(status, { mode: "intro", focus: null, side: null, auto: false });
    Object.assign(shell.settings, { closed: true, inside: false, ghost: true, shown: [true, true, true, true] });
    Object.assign(eye.goal, { cut: OPEN_FLOORS, depth: 0 });
    playScene(0);
    announce();
  }
  /** Hết màn chào: robot quay về chỗ, máy quay lùi ra và căn nhà mở. */
  function endIntro() {
    if (status.mode !== "intro") return;
    status.mode = "look";
    sceneAt = -1;
    onIntro(-1);
    const { home, walker } = robot;
    robot.state = "home";
    if (!walker.travel({ floor: walker.at.floor, x: home.position.x, z: home.position.z })) sendRobotHome();
    shell.settings.closed = false;
    showAll();
    lag = 0.9;
  }
  function introStep(seconds) {
    sceneLeft -= seconds;
    const { walker } = robot;
    if (!walker.step(seconds) && sceneAt > 0) {
      walker.face(Math.sin(eye.now.theta), Math.cos(eye.now.theta));
      walker.step(seconds);
    }
    if (sceneLeft <= 0) playScene(sceneAt + 1);
  }

  /** Một nhịp đi dạo. Trả về true khi còn gì chuyển động. */
  function walkStep(seconds) {
    const { theta } = eye.now;
    let moving = false;
    if ((steer.x || steer.y) && !me.onStairs()) {
      const right = [Math.cos(theta), -Math.sin(theta)];
      const ahead = [-Math.sin(theta), -Math.cos(theta)];
      me.push(steer.x * right[0] + steer.y * ahead[0], steer.x * right[1] + steer.y * ahead[1], seconds);
      moving = true;
      mark.visible = false;
    } else moving = me.step(seconds);
    const walking = Boolean((steer.x || steer.y) && !me.onStairs()) || me.isWalking();
    if (!walking) mark.visible = false;
    moving = visitor.animate(seconds, walking) || moving;

    if (robot) {
      const { walker } = robot;
      moving = walker.step(seconds) || moving;
      thinkAgain -= seconds;
      const gap = gapTo(walker);
      const wantsMe = robot.state === "coming" || (robot.follow && robot.state !== "leading");
      if (wantsMe && gap < TALK_GAP && !walker.onStairs()) walker.stop();
      else if (wantsMe && thinkAgain <= 0 && !walker.onStairs()) {
        walker.travel(me.at);
        thinkAgain = 0.5;
      }
      if (robot.state === "coming" && gap < TALK_GAP) robot.state = "here";
      if (robot.state === "leading" && !walker.isWalking() && !me.isWalking()) robot.state = "here";
      if (!walker.isWalking() && gap < 2.5) {
        walker.face(me.at.x - walker.at.x, me.at.z - walker.at.z);
        moving = walker.step(seconds) || moving;
        if (!walking) {
          me.face(walker.at.x - me.at.x, walker.at.z - me.at.z);
          moving = me.step(seconds) || moving;
        }
      }
      if (wantsMe && gap >= TALK_GAP) moving = true;
    }
    // Tầng phía trên chỉ hiện khi khách đã lên gần tới nơi, để không che mất người trên cầu thang.
    const highest = me.at.floor + (me.at.y > 2 ? 1 : 0);
    shell.settings.shown = [0, 1, 2, 3].map((floor) => floor <= highest);
    shell.settings.openFront = true;
    if (walking || moving) followMe();
    tellWalk();
    return moving;
  }

  // ---------- vòng vẽ ----------
  let slowFrames = 0;
  function watchSpeed(elapsed) {
    // Máy vẽ không kịp thì bớt nét, hình vẫn mượt.
    slowFrames = elapsed > 34 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames < 14 || sharpness <= 1) return;
    slowFrames = 0;
    sharpness = Math.max(1, sharpness * 0.75);
    renderer.setPixelRatio(sharpness);
    renderer.setSize(container.clientWidth, container.clientHeight, false);
  }
  const headSpot = new THREE.Vector3();
  function draw(time) {
    frame = 0;
    const elapsed = lastTime ? Math.min(time - lastTime, 200) : 16;
    if (lastTime) watchSpeed(time - lastTime);
    lastTime = time;
    const seconds = elapsed / 1000;
    let moving = false;
    if (status.auto && pointers.size === 0) {
      eye.goal.theta += seconds * 0.18;
      eye.now.theta += seconds * 0.18;
      moving = true;
    }
    if (status.mode === "walk") {
      // Máy vẽ chậm thì chia nhịp dài thành bước ngắn, để đi đúng tốc độ mà không nhảy qua đồ đạc.
      const beats = Math.ceil(seconds / 0.05);
      for (let i = 0; i < beats; i++) moving = walkStep(seconds / beats) || moving;
    }
    if (status.mode === "intro") {
      introStep(seconds);
      moving = true;
    } else if (robot?.state === "home") {
      if (robot.walker.step(seconds)) moving = true;
      else sendRobotHome();
    }
    if (calm.matches) eye.settle();
    else moving = eye.step(seconds, lag) || moving;
    if (travelling) ride();
    shell.settings.cut = eye.now.cut;
    shell.settings.glow = eye.now.night;
    moving = night.step(seconds, eye.now.night, { fires: festive, calm: calm.matches }) || moving;

    for (const item of items) {
      if (item === robotBody && robot) continue;
      if (item.position.y === 0) continue;
      item.position.y = Math.abs(item.position.y) < 0.002 || calm.matches ? 0 : item.position.y * Math.exp(-seconds * 8);
      renderer.shadowMap.needsUpdate = true;
      moving = true;
    }
    for (const door of doors) {
      const { key, open } = door.userData.door;
      const angle = openDoors.has(key) ? open : 0;
      if (door.rotation.y === angle) continue;
      const left = (angle - door.rotation.y) * (calm.matches ? 0 : Math.exp(-seconds * 6));
      door.rotation.y = Math.abs(left) < 0.002 ? angle : angle - left;
      renderer.shadowMap.needsUpdate = true;
      moving = true;
    }
    if (shell.step(time, { theta: eye.now.theta, phi: eye.now.phi, calm: calm.matches })) {
      renderer.shadowMap.needsUpdate = true;
      moving = true;
    }
    if (frameBox.visible) frameBox.setFromObject(furniture.selected());

    const { x, y, z, radius, theta, phi } = eye.now;
    const flat = radius * Math.sin(phi);
    camera.fov = eye.now.fov;
    camera.position.set(x + flat * Math.sin(theta), y + radius * Math.cos(phi), z + flat * Math.cos(theta));
    camera.lookAt(x, y, z);
    camera.setViewOffset(container.clientWidth, container.clientHeight, eye.now.shiftX, eye.now.shiftY, container.clientWidth, container.clientHeight);
    renderer.render(scene, camera);
    if (robot && status.mode === "walk") {
      robotBody.getWorldPosition(headSpot);
      headSpot.y += 1.3;
      headSpot.project(camera);
      onRobotAt(((headSpot.x + 1) / 2) * container.clientWidth, ((1 - headSpot.y) / 2) * container.clientHeight, robotBody.visible && headSpot.z < 1);
    }
    if (moving) requestDraw();
    else lastTime = 0;
  }
  /** Chỉ vẽ khi có gì đổi và khung đang ở trên màn hình, để máy không nóng. */
  function requestDraw() {
    if (frame || !onScreen || document.hidden) return;
    frame = requestAnimationFrame(draw);
  }

  // ---------- cử chỉ ----------
  const pointers = new Map();
  const spin = { theta: 0, phi: 0, at: 0 }; // tốc độ xoay lúc nhấc tay, để hình trôi thêm một đoạn rồi dừng
  let travelled = 0;
  let pinch = 0;
  let grabbed = null; // món đồ đang kéo, cùng chỗ bắt đầu
  let pressed = null; // món đồ dưới ngón tay lúc chạm xuống
  let turning = false; // đang giữ chuột phải: chỉ xoay góc nhìn, không chọn hay dời gì
  let hinted = false;
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const ray = new THREE.Raycaster();
  function castRay(event) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), camera);
  }
  const isShown = (object) => {
    for (let part = object; part; part = part.parent) if (!part.visible) return false;
    return true;
  };
  /** Khối đầu tiên dưới con trỏ, bỏ qua kính và tầng đang ẩn. */
  function objectAt(event) {
    castRay(event);
    return ray.intersectObjects(scene.children, true).find(({ object }) => object.isMesh && !object.userData.seeThrough && isShown(object))?.object;
  }
  function findUp(object, key) {
    for (let part = object; part; part = part.parent) if (part.userData[key]) return part;
    return null;
  }

  function pressDown(event) {
    if ((event.pointerType === "mouse" && event.button === 1) || status.mode === "intro") return;
    Object.assign(spin, { theta: 0, phi: 0, at: event.timeStamp });
    // Chạm vào khi hình còn đang trôi thì dừng ngay dưới ngón tay.
    if (travelling) Object.assign(eye.goal, { yaw: eye.now.yaw, pitch: eye.now.pitch });
    else Object.assign(eye.goal, { theta: eye.now.theta, phi: eye.now.phi });
    turning = event.pointerType === "mouse" && (event.button === 2 || event.ctrlKey);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    if (pointers.size === 2) {
      pinch = spread();
      dropItem();
    }
    if (pointers.size !== 1) return;
    travelled = 0;
    hinted = false;
    pressed = status.mode === "edit" && !turning ? findUp(objectAt(event), "item") : null;
    if (!pressed) return;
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
    const deep = ((grabbed.fromY - event.clientY) * grabbed.scale) / Math.max(Math.cos(eye.now.phi), 0.4);
    const sin = Math.sin(eye.now.theta);
    const cos = Math.cos(eye.now.theta);
    furniture.moveTo(grabbed.item, grabbed.x + cos * across - sin * deep, grabbed.z - sin * across - cos * deep);
    renderer.shadowMap.needsUpdate = true;
    requestDraw();
  }
  const tilt = (phi) => clamp(phi, status.mode === "walk" ? 0.35 : STEEPEST, status.mode === "walk" ? 1.3 : FLATTEST);
  function move(event) {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    travelled += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 2) {
      const next = spread();
      if (pinch && next) zoom(pinch / next, 0.12);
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
      onSay('Đồ vật đang khoá. Bấm "Mở khoá" để dời.');
    }
    // Ngón tay: vuốt hết bề ngang màn hình là xoay hơn nửa vòng. Chuột thì đi quãng dài hơn nên xoay chậm hơn.
    const isMouse = event.pointerType === "mouse";
    if (travelling) {
      // Kéo khung cảnh theo tay: hết bề ngang khung là ngó sang chừng một khung hình.
      const sight = (eye.now.fov * Math.PI) / 180;
      eye.goal.yaw = clamp(eye.goal.yaw + (dx / container.clientHeight) * sight * (isMouse ? 1.2 : 1.6), -2.6, 2.6);
      eye.goal.pitch = clamp(eye.goal.pitch + (dy / container.clientHeight) * sight * (isMouse ? 1.1 : 1.4), -0.7, 0.7);
      lag = 0.07;
      requestDraw();
      return;
    }
    const turned = -dx * (isMouse ? 0.006 : 4.3 / Math.min(container.clientWidth, 900));
    const tilted = -dy * (isMouse ? 0.005 : 3.6 / Math.min(container.clientHeight, 900));
    eye.goal.theta += turned;
    eye.goal.phi = tilt(eye.goal.phi + tilted);
    lag = 0.07;
    const span = Math.max(8, event.timeStamp - spin.at) / 1000;
    Object.assign(spin, { theta: spin.theta * 0.6 + (turned / span) * 0.4, phi: spin.phi * 0.6 + (tilted / span) * 0.4, at: event.timeStamp });
    if (status.side) {
      status.side = null;
      announce();
    }
    requestDraw();
  }
  function release(event) {
    if (!pointers.delete(event.pointerId)) return;
    const wasDragging = Boolean(grabbed);
    dropItem();
    if (pointers.size === 0 && !travelling && !wasDragging && travelled > 12 && event.timeStamp - spin.at < 60 && !calm.matches) {
      eye.goal.theta += clamp(spin.theta * 0.3, -2, 2);
      eye.goal.phi = tilt(eye.goal.phi + clamp(spin.phi * 0.16, -0.4, 0.4));
      lag = 0.5;
      requestDraw();
    }
    if (event.type === "pointerup" && pointers.size === 0 && travelled < 6 && !pressed && !turning) tap(event);
    if (status.auto) requestDraw();
  }
  function tap(event) {
    const object = objectAt(event);
    const door = findUp(object, "door");
    if (door) {
      const { key } = door.userData.door;
      if (!openDoors.delete(key)) openDoors.add(key);
      onSay(`${key === "wc" ? "Cửa nhà vệ sinh" : "Cửa chính"}: ${openDoors.has(key) ? "đã mở" : "đã đóng"}`);
      requestDraw();
      return;
    }
    if (status.mode === "edit") choose(null);
    if (status.mode !== "walk") return;
    if (findUp(object, "item") === robotBody) {
      callRobot();
      return;
    }
    // Bấm xuống sàn để đi tới đó.
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -me.at.floor * FH);
    const spot = ray.ray.intersectPlane(ground, new THREE.Vector3());
    if (!spot || !me.travel({ floor: me.at.floor, x: spot.x, z: spot.z })) return;
    floors[me.at.floor].add(mark);
    mark.position.set(clamp(spot.x, -1.7, 1.7), 0.03, clamp(spot.z, -4, 4));
    mark.visible = true;
    requestDraw();
  }
  /**
   * Lúc xem, lăn xuống là đi tiếp trên đường tham quan, lăn lên là lùi lại. Vừa cuộn trang tới thì đà cuộn còn lại vẫn là của trang;
   * đi hết đường mà còn lăn, hoặc lùi hết cỡ mà còn lăn lên, thì trang cuộn tiếp như thường.
   */
  function wheel(event) {
    if (status.mode === "intro") return;
    const amount = event.deltaY || event.deltaX;
    const isPinch = event.ctrlKey || event.metaKey;
    if (status.mode === "look" && !isPinch) {
      const isRested = event.timeStamp - lastWheel > 320;
      lastWheel = event.timeStamp;
      if (!engaged || !(holdsWheel || isRested)) return;
      const isDone = amount > 0 ? eye.goal.depth >= DEEPEST - 0.001 : eye.goal.depth <= 0.001;
      if (isDone && !status.side) {
        // Vừa tới cuối đường thì giữ lại đã, nghỉ tay rồi lăn tiếp mới rời đi: không bị trôi mất góc cuối theo đà.
        if (holdsWheel && !isRested) event.preventDefault();
        else holdsWheel = false;
        return;
      }
      holdsWheel = true;
      event.preventDefault();
      if (status.side) zoom(Math.exp(clamp(amount, -100, 100) * 0.0015));
      else moveAlong(clamp(amount, -140, 140) * 0.0026, 0.32);
      return;
    }
    event.preventDefault();
    if (status.mode === "edit" && event.shiftKey) act("rotate")(clamp(amount, -60, 60) * 0.003);
    else zoom(Math.exp(clamp(amount, -100, 100) * (isPinch ? 0.006 : 0.0015)));
  }

  function setEditing(value) {
    if (value === (status.mode === "edit")) return;
    if (value) endWalk();
    if (value) endIntro();
    if (value && travelling) showFloor(status.focus ?? 1);
    status.mode = value ? "edit" : "look";
    grabbed = null;
    choose(null);
    if (!value) nav.refresh();
    announce();
  }

  const stop = new AbortController();
  const listen = (target, name, handler, options) => target.addEventListener(name, handler, { ...options, signal: stop.signal });
  listen(canvas, "pointerdown", pressDown);
  listen(canvas, "pointermove", move);
  listen(canvas, "pointerup", release);
  listen(canvas, "pointercancel", release);
  listen(canvas, "wheel", wheel, { passive: false });
  listen(canvas, "contextmenu", (event) => event.preventDefault());
  listen(document, "visibilitychange", requestDraw);
  listen(canvas, "webglcontextlost", () => onLost());

  container.append(canvas);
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
    // Đồ đã xoá và nhân vật có thể đang ở ngoài scene.
    [scene, visitor.body, mark, ...items].forEach((part) => part.traverse(clear));
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }

  furnitureChanged();
  announce();
  // Vẽ khung đầu tiên ngay, để ảnh tĩnh nhường chỗ mà không chớp.
  draw(performance.now());
  return {
    /** Mở nhà: máy quay tiến vào, mái nhấc lên, tường che tầm nhìn hạ xuống. greets: có màn chào trước. */
    enter({ greets = false } = {}) {
      if (status.open) return;
      status.open = true;
      if (greets && !calm.matches) {
        startIntro();
        return;
      }
      shell.settings.closed = false;
      aim(wholeHouse, 0.85);
      announce();
    },
    /** Khép nhà lại như lúc chưa cuộn tới. */
    leave() {
      if (!status.open) return;
      setEditing(false);
      endWalk();
      endIntro();
      sendRobotHome();
      showAll();
      openDoors.clear();
      Object.assign(status, { open: false, auto: false });
      Object.assign(shell.settings, { closed: true, inside: false, ghost: true, walls: "auto" });
      aim(farAway, 0.6);
      announce();
    },
    /** Khách vào hẳn phần 3D hay đã thoát ra để cuộn trang. */
    setEngaged(value) {
      engaged = value;
      holdsWheel = false;
      lastWheel = performance.now();
    },
    greet() {
      if (status.mode === "look") startIntro();
    },
    nextLine: () => status.mode === "intro" && playScene(sceneAt + 1),
    skipIntro: endIntro,
    goTo,
    step,
    showAll,
    showFloor,
    toggleFloor,
    showSide,
    setWalls(mode) {
      shell.settings.walls = mode;
      requestDraw();
      announce();
    },
    setAuto(value) {
      if (value && travelling) showAll();
      status.auto = value;
      status.side = null;
      requestDraw();
      announce();
    },
    zoom,
    turn,
    /** Phần đáy và phần bên phải của khung đang bị nút hay khung trò chuyện che, tính bằng điểm ảnh: hình lùi sang phía còn trống. */
    setCovered(bottom, right = 0) {
      const before = room;
      room = status.mode === "look" ? clamp(1 - bottom / container.clientHeight, 0.6, 1) : 1;
      Object.assign(eye.goal, { shiftX: right / 2, shiftY: bottom / 2 });
      if (status.mode === "look" && !travelling) eye.goal.radius *= before / room;
      requestDraw();
    },
    setEditing,
    startWalk,
    endWalk,
    steer(x, y) {
      Object.assign(steer, { x, y });
      requestDraw();
    },
    takeStairs,
    goToFloor(id) {
      if (id <= OPEN_FLOORS && me.travel([SPOTS.tables, SPOTS.sofa][id - 1])) requestDraw();
    },
    callRobot,
    lead,
    follow(value) {
      if (!robot) return;
      robot.follow = value;
      if (!value) robot.walker.stop();
      tellWalk();
      requestDraw();
    },
    destroy,
    furniture: Object.fromEntries(["rotate", "changeFloor", "toggleLock", "remove", "restore", "toggleLockAll", "reset"].map((name) => [name, act(name)])),
  };
}

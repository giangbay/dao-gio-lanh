// Chuyển động mềm: bắt đầu chậm, kết thúc chậm, đổi ý giữa chừng không giật.
const smooth = (t) => t * t * t * (t * (6 * t - 15) + 10);

/** Một con số trượt từ giá trị này sang giá trị khác trong thời gian cho trước (mili giây). */
export function createGlide(value) {
  let from = value;
  let target = value;
  let start = 0;
  let span = 0;
  return {
    value,
    get target() {
      return target;
    },
    to(next, now, { delay = 0, duration = 700 } = {}) {
      if (next === target) return;
      from = this.value;
      target = next;
      start = now + delay;
      span = duration;
    },
    /** Trả về true khi còn đang trượt. */
    step(now) {
      if (this.value === target) return false;
      const t = span ? (now - start) / span : 1;
      this.value = t >= 1 ? target : t <= 0 ? from : from + (target - from) * smooth(t);
      return true;
    },
  };
}

/** Bám theo một đích có thể đổi liên tục, như máy quay theo người chơi. Giữ vận tốc nên không khựng. */
export function createFollower(values) {
  const now = { ...values };
  const goal = { ...values };
  const speed = Object.fromEntries(Object.keys(values).map((key) => [key, 0]));
  return {
    now,
    goal,
    /** Đứng ngay vào đích, ví dụ khi ngón tay đang kéo. */
    settle(...keys) {
      for (const key of keys.length ? keys : Object.keys(now)) {
        now[key] = goal[key];
        speed[key] = 0;
      }
    },
    step(seconds, lag) {
      let moving = false;
      const rate = 2 / lag;
      const x = rate * seconds;
      const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
      for (const key of Object.keys(now)) {
        const gap = now[key] - goal[key];
        if (Math.abs(gap) < 0.0006 && Math.abs(speed[key]) < 0.004) {
          now[key] = goal[key];
          speed[key] = 0;
          continue;
        }
        const pull = (speed[key] + rate * gap) * seconds;
        speed[key] = (speed[key] - rate * pull) * decay;
        now[key] = goal[key] + (gap + pull) * decay;
        moving = true;
      }
      return moving;
    },
  };
}

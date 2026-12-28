// Từ bằng chứng thị trường, số liệu của quán và lựa chọn của chủ quán, tính mỗi tuần làm dạng nào mấy bài.
export const PARTS = ["sang", "trua", "chieu"];
export const CHOICES = ["nhieu", "vua", "it", "nghi"];
const PER_WEEK = 21;
const ENOUGH = 3; // dưới 3 bài thì số liệu của quán chưa nói lên điều gì

export function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
export const reactionsOf = (post) => post.camXuc + post.binhLuan + post.chiaSe;

/** Mỗi nhóm bài so với mức thường của chính trang: 1 là bằng, 1,5 là gấp rưỡi. Chưa đủ bài thì `lan` là null. */
export function compare(posts, keyOf) {
  const usual = median(posts.map(({ thay }) => thay));
  const groups = Map.groupBy(posts, keyOf);
  return new Map([...groups].map(([key, own]) => [key, {
    bai: own.length,
    thay: median(own.map(({ thay }) => thay)),
    tuongTac: median(own.map(reactionsOf)),
    lan: own.length >= ENOUGH && posts.length > own.length && usual > 0 ? median(own.map(({ thay }) => thay)) / usual : null,
  }]));
}

/** Số bài mỗi tuần của từng dạng, cộng lại đúng 21. */
export function quotas(forms, own, choices) {
  const wanted = forms.map(({ ma, muc }) => {
    const choice = choices[ma] ?? "vua";
    if (choice === "nghi") return 0;
    if (choice === "it") return 1;
    const ratio = own.get(ma)?.lan;
    const learned = ratio == null ? muc : ratio >= 1.2 ? muc * 1.5 : ratio <= 0.8 ? muc / 2 : muc;
    return choice === "nhieu" ? learned + 2 : learned;
  });
  const total = wanted.reduce((sum, value) => sum + value, 0);
  if (total === 0) return new Map(forms.map(({ ma }) => [ma, 0]));
  const exact = wanted.map((value) => (value * PER_WEEK) / total);
  const shares = exact.map(Math.floor);
  const order = exact.map((value, index) => [value - shares[index], index]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let left = PER_WEEK - shares.reduce((sum, value) => sum + value, 0), at = 0; left > 0; left -= 1, at += 1) shares[order[at % order.length][1]] += 1;
  return new Map(forms.map(({ ma }, index) => [ma, shares[index]]));
}

/** Xếp 21 bài vào 7 ngày: ba bài một ngày khác dạng nhau, dạng nhiều bài thì rải đều. */
export function layOut(shares, turn = 0) {
  const left = new Map([...shares].filter(([, count]) => count > 0));
  const last = new Map();
  const days = [];
  for (let day = 0; day < 7; day += 1) {
    const today = [];
    for (let part = 0; part < PARTS.length; part += 1) {
      const slot = day * PARTS.length + part;
      const names = [...left.keys()];
      const pick = names
        .filter((name) => left.get(name) > 0)
        .map((name, index) => ({
          name,
          // Dạng nào chậm so với nhịp đều thì tới lượt; vừa làm xong hoặc đã có trong ngày thì lùi lại.
          score: left.get(name) / shares.get(name) + (left.get(name) * 3) / (21 - slot) - (today.includes(name) ? 9 : 0) - (slot - (last.get(name) ?? -9) < 3 ? 2 : 0) + ((index + turn) % names.length) * 0.01,
        }))
        .sort((a, b) => b.score - a.score)[0];
      if (!pick) { today.push(""); continue; }
      left.set(pick.name, left.get(pick.name) - 1);
      last.set(pick.name, slot);
      today.push(pick.name);
    }
    days.push(today);
  }
  return days;
}

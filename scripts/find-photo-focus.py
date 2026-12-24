#!/usr/bin/env python3
"""Tìm điểm nổi bật của từng ảnh minh hoạ rồi ghi vào src/data/photoFocus.json, để ảnh bị cắt vuông hay cắt ngang vẫn giữ đúng chủ thể.

Cách tính, trên ảnh thu nhỏ 96 điểm:
  1. Độ khác màu với nền chung và với vùng quanh nó (không gian màu Lab).
  2. Độ sắc nét: chủ thể thường nét, hậu cảnh thường nhoè.
  3. Độ rực màu, và một chút ưu tiên cho giữa ảnh.
Sau đó mỗi chiều lấy khoảng ngắn nhất chứa 62% tổng độ nổi bật; tâm khoảng đó là điểm chính.
Chạy lại sau khi thêm ảnh: python3 scripts/find-photo-focus.py (cần numpy và Pillow). Ảnh nào máy chọn chưa đúng thì ghi tay ở FIXED.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PHOTOS = ROOT / "public/photos/minh-hoa"
FIXED = json.loads((ROOT / "src/data/photoFocus.fixed.json").read_text()) if (ROOT / "src/data/photoFocus.fixed.json").exists() else {}


def lab(image):
    rgb = np.asarray(image, dtype=np.float64) / 255
    rgb = np.where(rgb > 0.04045, ((rgb + 0.055) / 1.055) ** 2.4, rgb / 12.92)
    xyz = rgb @ np.array([[0.4124, 0.2126, 0.0193], [0.3576, 0.7152, 0.1192], [0.1805, 0.0722, 0.9505]]) / [0.9505, 1, 1.089]
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def blur(values, radius):
    image = Image.fromarray(values.astype(np.float32), mode="F")
    return np.asarray(image.resize((max(1, image.width // radius), max(1, image.height // radius)), Image.BOX).resize(image.size, Image.BICUBIC))


def unit(values):
    low, high = np.percentile(values, 5), np.percentile(values, 99)
    return np.clip((values - low) / max(1e-6, high - low), 0, 1)


def saliency(image):
    image = image.convert("RGB")
    image.thumbnail((96, 96), Image.LANCZOS)
    colors = lab(image)
    edge = np.concatenate([colors[:4].reshape(-1, 3), colors[-4:].reshape(-1, 3), colors[:, :4].reshape(-1, 3), colors[:, -4:].reshape(-1, 3)])
    against_edge = np.linalg.norm(colors - np.median(edge, 0), axis=2)
    around = np.stack([blur(colors[..., channel], 24) for channel in range(3)], -1)
    against_around = np.linalg.norm(colors - around, axis=2)
    gray = colors[..., 0]
    detail = np.abs(gray - blur(gray, 2))
    sharp = blur(detail, 8)
    vivid = np.hypot(colors[..., 1], colors[..., 2])
    height, width = gray.shape
    y, x = np.mgrid[0:height, 0:width]
    centre = np.exp(-(((x / width - 0.5) / 0.42) ** 2 + ((y / height - 0.52) / 0.46) ** 2))
    score = (0.34 * unit(against_edge) + 0.24 * unit(against_around) + 0.26 * unit(sharp) + 0.16 * unit(vivid)) * (0.35 + 0.65 * centre)
    score = blur(score, 5)
    return np.where(score > np.percentile(score, 55), score, 0) ** 1.5


def shortest(weights, share=0.62):
    total = np.cumsum(np.concatenate([[0], weights]))
    best = (len(weights) + 1, 0)
    end = 0
    for start in range(len(weights)):
        while end < len(weights) and total[end] - total[start] < share * total[-1]:
            end += 1
        if total[end] - total[start] >= share * total[-1]:
            best = min(best, (end - start, start))
    return (best[1] + best[0] / 2) / len(weights)


def focus(path):
    score = saliency(Image.open(path))
    return [round(float(shortest(score.sum(axis))), 2) for axis in (0, 1)]


if __name__ == "__main__":
    photos = json.loads((ROOT / "src/data/stockPhotos.json").read_text())
    points = {key: FIXED.get(key) or focus(PHOTOS / f"{key}-{min(photo['widths'])}.webp") for key, photo in photos.items()}
    lines = ",\n".join(f"  {json.dumps(key)}: {json.dumps(point)}" for key, point in points.items())
    (ROOT / "src/data/photoFocus.json").write_text("{\n" + lines + "\n}\n")
    print(f"Đã tìm điểm chính của {len(points)} ảnh", file=sys.stderr)

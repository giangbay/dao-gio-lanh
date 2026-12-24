import { randomBytes } from "node:crypto";

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g;

export const text = (value, max) =>
  typeof value === "string" ? value.replace(CONTROL, "").trim().slice(0, max) : "";
/** Số nguyên trong khoảng; thiếu hoặc sai thì là 0. */
export const integer = (value, min, max) => {
  const number = Math.round(Number(value));
  return Math.min(max, Math.max(min, Number.isFinite(number) ? number : 0));
};
export const oneOf = (value, list, fallback) => (list.includes(value) ? value : fallback);
export const isDate = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
export const slugify = (value) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
export const newId = () => randomBytes(8).toString("hex");

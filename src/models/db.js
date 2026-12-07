import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { randomUUID } from "crypto";

export const DB_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../data/db.json");

function load() {
  if (!fs.existsSync(DB_FILE)) {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify({ rooms: [], bookings: [], reviews: [], settings: {} }, null, 2));
  }
  const data = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  data.rooms ||= [];
  data.bookings ||= [];
  data.reviews ||= [];
  data.settings ||= {};
  return data;
}
const save = (data) => fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));

export const db = {
  getSettings: () => load().settings,
  setSettings(patch) {
    const data = load();
    data.settings = { ...data.settings, ...patch };
    save(data);
    return data.settings;
  },
  all: (col) => load()[col],
  get: (col, id) => load()[col].find((x) => x.id === id),
  insert(col, item) {
    const data = load();
    const row = { id: randomUUID(), createdAt: new Date().toISOString(), ...item };
    data[col].push(row);
    save(data);
    return row;
  },
  update(col, id, patch) {
    const data = load();
    const i = data[col].findIndex((x) => x.id === id);
    if (i < 0) return null;
    data[col][i] = { ...data[col][i], ...patch, updatedAt: new Date().toISOString() };
    save(data);
    return data[col][i];
  },
  remove(col, id) {
    const data = load();
    const before = data[col].length;
    data[col] = data[col].filter((x) => x.id !== id);
    save(data);
    return data[col].length < before;
  },
};

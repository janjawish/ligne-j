// Télécharge « Régularité mensuelle Transilien » (SNCF Voyageurs, data.gouv.fr)
// et écrit src/data/ponctualite.json. Aucun appel réseau côté client.
//
//   node scripts/build-data.mjs            échoue si le téléchargement échoue
//   node scripts/build-data.mjs --keep     garde le JSON existant en cas d'échec
//   node scripts/build-data.mjs --file x   lit un CSV local au lieu du réseau

import { readFile, writeFile, mkdir, access } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, "src/data/ponctualite.json");

const RESOURCE_ID = "95036f57-78c3-44e2-bd9c-85429e3e2919";
const CSV_URL = `https://www.data.gouv.fr/api/1/datasets/r/${RESOURCE_ID}`;
const TABULAR_URL = `https://tabular-api.data.gouv.fr/api/resources/${RESOURCE_ID}/data/?page_size=200`;
const DATASET_URL = "https://www.data.gouv.fr/datasets/regularite-mensuelle-transilien";
const MONTHS_KEPT = 60;
const MIN_LINES_FOR_MEAN = 5;

const args = process.argv.slice(2);
const keep = args.includes("--keep");
const fileArg = args.includes("--file") ? args[args.indexOf("--file") + 1] : null;

const norm = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/^﻿/, "")
    .trim()
    .toLowerCase();

function parseCsv(text) {
  text = text.replace(/^﻿/, "");
  const firstLine = text.slice(0, text.indexOf("\n"));
  const sep = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ";" : ",";
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

// Repère les colonnes par nom, pour encaisser un changement d'ordre ou d'accent.
function toRecords(objects) {
  if (!objects.length) throw new Error("jeu de données vide");
  const keys = Object.keys(objects[0]);
  const find = (test) => keys.find((k) => test(norm(k)));
  const kDate = find((k) => k === "date");
  const kService = find((k) => k === "service");
  const kLine = find((k) => k === "ligne");
  const kName = find((k) => k.startsWith("nom de la ligne"));
  const kRate = find((k) => k.startsWith("taux de ponctualite"));
  if (!kDate || !kLine || !kRate) throw new Error(`colonnes introuvables dans ${JSON.stringify(keys)}`);

  return objects
    .map((o) => ({
      month: String(o[kDate] ?? "").slice(0, 7),
      service: norm(kService ? o[kService] : "transilien"),
      line: String(o[kLine] ?? "").trim().toUpperCase(),
      name: kName ? String(o[kName] ?? "").trim() : "",
      rate: typeof o[kRate] === "number" ? o[kRate] : parseFloat(String(o[kRate]).replace(",", ".")),
    }))
    .filter((r) => /^\d{4}-\d{2}$/.test(r.month) && /^[A-Z]$/.test(r.line) && Number.isFinite(r.rate));
}

async function fetchCsv() {
  const res = await fetch(CSV_URL, { redirect: "follow", signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`CSV HTTP ${res.status}`);
  return toRecords(parseCsv(await res.text()));
}

async function fetchTabular() {
  const all = [];
  let url = TABULAR_URL;
  for (let page = 0; url && page < 100; page++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`API tabulaire HTTP ${res.status}`);
    const json = await res.json();
    all.push(...json.data);
    url = json.links?.next ?? null;
  }
  return toRecords(all);
}

async function load() {
  if (fileArg) return toRecords(parseCsv(await readFile(resolve(fileArg), "utf8")));
  try {
    return await fetchCsv();
  } catch (e) {
    console.warn(`[data] CSV indisponible (${e.message}), repli sur l'API tabulaire`);
    return await fetchTabular();
  }
}

function build(records) {
  const transilien = records.filter((r) => r.service === "transilien");
  const jMonths = [...new Set(transilien.filter((r) => r.line === "J").map((r) => r.month))].sort();
  if (jMonths.length < 12) throw new Error(`ligne J : ${jMonths.length} mois seulement`);
  const months = jMonths.slice(-MONTHS_KEPT);
  const monthSet = new Set(months);

  const byLine = new Map();
  for (const r of transilien) {
    if (!monthSet.has(r.month)) continue;
    if (!byLine.has(r.line)) byLine.set(r.line, { id: r.line, name: r.name, values: {} });
    byLine.get(r.line).values[r.month] = Math.round(r.rate * 1000) / 1000;
  }

  const lines = [...byLine.values()]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((l) => ({ id: l.id, name: l.name, values: months.map((m) => l.values[m] ?? null) }));

  const others = lines.filter((l) => l.id !== "J");
  const mean = months.map((_, i) => {
    const vals = others.map((l) => l.values[i]).filter((v) => v != null);
    return vals.length >= MIN_LINES_FOR_MEAN
      ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 1000) / 1000
      : null;
  });

  return {
    generatedAt: new Date().toISOString(),
    source: {
      title: "Régularité mensuelle Transilien",
      producer: "SNCF Voyageurs",
      url: DATASET_URL,
      license: "ODbL",
      licenseUrl: "https://opendatacommons.org/licenses/odbl/1-0/",
    },
    months,
    lines,
    mean,
  };
}

try {
  const data = build(await load());
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(data));
  console.log(`[data] ${data.lines.length} lignes, ${data.months[0]} à ${data.months.at(-1)}`);
} catch (e) {
  const exists = await access(OUT).then(() => true, () => false);
  if (keep && exists) {
    console.warn(`[data] échec (${e.message}), JSON existant conservé`);
  } else {
    console.error(`[data] échec : ${e.message}`);
    process.exit(1);
  }
}

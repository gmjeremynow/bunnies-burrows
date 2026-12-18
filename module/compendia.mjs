/**
 * Builds world compendia from the JSON data shipped with the system.
 */
import { SYSTEM_ID } from "./config.mjs";
export const DATA_VERSION = "1";

const PACKS = [
  { name: "bnb-herbs", label: "Herbal of Black Adder", file: "herbs.json", type: "Item", folder: d => [d.folder?.[0], d.folder?.[1]] },
  { name: "bnb-bestiary", label: "Bestiary", file: "creatures.json", type: "Actor", folder: d => d.folder }
];

async function makeFolders(paths, type, pack) {
  const byPath = new Map();
  const all = [...new Set(paths.filter(Boolean).map(p => [].concat(p).filter(Boolean).join("/")).filter(Boolean))];
  const depthMax = Math.max(0, ...all.map(p => p.split("/").length));
  for (let depth = 1; depth <= depthMax; depth++) {
    const want = [...new Set(all.filter(p => p.split("/").length >= depth).map(p => p.split("/").slice(0, depth).join("/")))].filter(p => !byPath.has(p)).sort();
    if (!want.length) continue;
    const created = await Folder.createDocuments(want.map(p => {
      const parts = p.split("/");
      return { name: parts.at(-1), type, folder: depth === 1 ? null : byPath.get(parts.slice(0, -1).join("/")), sorting: "a" };
    }), { pack });
    want.forEach((p, i) => byPath.set(p, created[i].id));
  }
  return byPath;
}

export async function offerImport() {
  if (game.settings.get(SYSTEM_ID, "compendiaVersion") === DATA_VERSION) return;
  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: "Bunnies & Burrows: Compendia" },
    content: `<p>Create world compendia with the herbs and the bestiary?</p>
      <p class="hint">You can do this later from <em>Game Settings → Configure Settings → Bunnies &amp; Burrows</em>.</p>`,
    rejectClose: false
  });
  if (ok) await importCompendia();
  else await game.settings.set(SYSTEM_ID, "compendiaVersion", DATA_VERSION);
}

export async function importCompendia({ confirm = false } = {}) {
  if (!game.user.isGM) return;
  if (confirm) {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Build Compendia" }, rejectClose: false,
      content: "<p>Rebuild the Bunnies &amp; Burrows compendia? Existing copies in this world are replaced.</p>"
    });
    if (!ok) return;
  }
  const CC = foundry.documents.collections.CompendiumCollection;
  for (const def of PACKS) {
    const data = await (await fetch(`systems/${SYSTEM_ID}/data/${def.file}`)).json();
    const existing = game.packs.get(`world.${def.name}`);
    if (existing) await existing.deleteCompendium();
    const pack = await CC.createCompendium({ name: def.name, label: def.label, type: def.type });
    const byPath = await makeFolders(data.map(def.folder), def.type, pack.collection);
    const docs = data.map(d => {
      const c = { ...d }; delete c.folder;
      const f = [].concat(def.folder(d) ?? []).filter(Boolean).join("/");
      c.folder = f ? byPath.get(f) ?? null : null;
      return c;
    });
    const cls = def.type === "Actor" ? Actor : Item;
    for (let i = 0; i < docs.length; i += 100) await cls.createDocuments(docs.slice(i, i + 100), { pack: pack.collection });
    ui.notifications.info(`${def.label}: ${docs.length} entries.`);
  }
  await game.settings.set(SYSTEM_ID, "compendiaVersion", DATA_VERSION);
}

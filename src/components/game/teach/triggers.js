// What the world shows right now, read as teaching signals. Pure: it doesn't
// know what is lit or what has prerequisites - the runner filters those.
//
// Signal: { id, kind: "pending" | "ready" | "silent", line: string | null, from }
//   pending - the trigger is seen and the moment waits on an act (matter);
//   ready   - the moment can play (line null: unveil with no line);
//   silent  - the player found it themselves (opened its panel).
//   from    - which mark the thread of light starts at: event | place | people | ship.
import { momentLine } from "../content/spectrum.js";
import { canBuild } from "../content/artifacts.js";
import { isAvailable } from "../world/materials.js";

const SILENT_PANELS = [["matter", "materials"], ["crafting", "outfitting"], ["self", "self"]];
const MATTER_SOURCES = new Set(["supernova", "merger"]);

/**
 * @param {{ universe?: object, marks?: object, events?: object[], opened: (panelId: string) => boolean }} input
 * @returns {{ id: string, kind: string, line: string | null, from: string }[]}
 */
export function evaluateTriggers({ universe, marks, events, opened }) {
  const out = [];
  const u = universe || {};
  const mk = marks || {};
  const evs = Array.isArray(events) ? events : [];
  const ctx = (extra) => ({ universe: u, marks: mk, ...extra });
  const materials = u.materials || {};

  for (const [id, panel] of SILENT_PANELS) {
    if (opened(panel)) out.push({ id, kind: "silent", line: null, from: "ship" });
  }

  if (mk.event?.kind === "supernova" && mk.event.on) {
    out.push({ id: "matter", kind: "pending", line: momentLine("matter", ctx()), from: "event" });
  }
  if (evs.some((e) => e?.kind === "harvest" && MATTER_SOURCES.has(e.source))) {
    out.push({ id: "matter", kind: "ready", line: null, from: "event" });
  }

  const crafting = momentLine("crafting", ctx());
  if (crafting) out.push({ id: "crafting", kind: "ready", line: crafting, from: "ship" });

  if (canBuild(materials, "beacon").ok) {
    out.push({ id: "beacons", kind: "ready", line: momentLine("beacons", ctx()), from: mk.place?.on ? "place" : "ship" });
  }

  if (mk.event?.kind === "merger" && isAvailable("gold", u.currentState)) {
    out.push({ id: "elements", kind: "ready", line: momentLine("elements", ctx()), from: "event" });
  }

  if (canBuild(materials, "monument").ok) {
    out.push({ id: "monuments", kind: "ready", line: momentLine("monuments", ctx()), from: "ship" });
  }

  const self = evs.find((e) => e?.kind === "self");
  if (self) out.push({ id: "self", kind: "ready", line: momentLine("self", ctx({ why: self.why })), from: "people" });

  return out;
}

// src/components/game/curator/advisorLines.js
//
// What the advisor (curator/advisor.js) says: where the thing you need is,
// in compass words and a rough distance. Stage directions per curator/script.js.

export const ADVISOR = {
  stability60: (dir, far) => `{worried}The fabric is thinning.{p} The nearest awake tear is ${dir}, ${far}.`,
  stability45: (dir, far) => `{worried}It's fraying, warden.{p} There's an awake tear ${dir}, ${far}.{p}{dry} Seal it [F].`,
  stability30: (dir, far) => `{warning}The universe is close to tearing.{p} Go ${dir}, ${far}, and seal it.`,
  people: {
    war: (dir, far) => `{worried}{point:people}Your people are at war, and you're far from them.{p} They're ${dir}, ${far}.{p}{dry} Locator [B].`,
    siege: (dir, far) => `{warning}{point:people}Your people are under siege.{p} Go ${dir}, ${far}. Locator [B].`,
  },
  salvage: (dir, far) => `{worried}Your hull won't take much more.{p} Salvage, ${dir}, ${far}.{p}{dry} Fly through it.`,
  wrongWay: (dir, far) => `{skeptical}Wrong way, warden.{p} It's ${dir}, ${far}.`,
  comet: (dir, far) => `{curious}{point:comet}There's a world with water ${dir}, ${far}.{p} Throw it there before it melts.`,
  rumourNear: "{sly}We're inside the lead.{p} Sweep [E]. It's close.",
  afford: (label) => `{sly}You could afford the ${label} upgrade in Outfitting.{p}{dry} Just saying.`,
  survey: (label) => `{proud}One task left on today's survey:{p} ${label}.`,
  aimless: {
    directive: (label) => `{curious}Idle hands, warden.{p} ${label}, if you want something to do.`,
    lead: (dir, far) => `{curious}Nothing here needs you.{p} There's a lead on your map [M], ${dir}, ${far}.`,
    notable: (dir, far) => `{curious}Something worth scanning, ${dir}, ${far}.{p}{dry} Go and look [V].`,
  },
};

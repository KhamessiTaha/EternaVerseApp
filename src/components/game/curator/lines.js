// src/components/game/curator/lines.js
//
// Everything new the Curator says as the Eye: answers to what you ask it, what
// it says when poked or stared at, its reactions, and the lines that bring
// back what you once told it. Stage directions per curator/script.js.
// Copy is fixed by the plan (docs/superpowers/plans/2026-12-31-curator-eye.md).

export const ASK = {
  text: "{curious}Yes, warden?",
  options: [
    { label: "What should I do now?", lean: "thinking" },
    { label: "How are my people?", lean: "fond" },
    { label: "What is that?", lean: "curious" },
    { label: "Tell me something", lean: "sly" },
    { label: "Everything you've said", lean: "wistful" },
  ],
};

export const WHAT_NOW = {
  noneCiv: "{thinking}Hm...{pp}{curious}{point:civ} There. That world.{p} Someone down there has only just found fire.{p}{fond} Go to them [G], warden. Everything worth doing starts with a people.",
  none: "{thinking}Hm...{pp}{curious} You have no people yet.{p} Open the Locator [B] and find a world with someone on it.{p}{fond} Everything worth doing starts there.",
  siege: "{warning}{point:people}Them. Now.{p} Ships they didn't build, over a world that didn't ask.{p} Open the Locator [B] and fly.",
  war: "{worried}{point:people}Your people first.{p} They're at war, and wars are where peoples end.{p}{dry} Go to them [G].",
  lost: "{grief}Find another people.{pp} I know.{p}{fond} Find them anyway.",
  ascended: "{wistful}You've done the only thing that outlasts an ending.{pp}{fond} Find another people, if you like.{p} Or we could just watch it for a while.",
  situation: "{warning}{point:situation}That, first.{p} It won't wait for you.{p}{dry} Nothing out here does.",
  comet: "{curious}{point:comet}The Life Comet.{p}{fond} Tow it to a world with water before it melts,{p} and someone will remember your name.",
  directive: (tierName, label, hint) =>
    `{thinking}Hm.{pp}{proud}{point:people} ${tierName} now.{p}{curious} The next thing I'd do:{p} ${label}.{p}{dry} ${hint}.`,
  otherwise: "{fond}{point:people}Raise them.{p} Every stage they reach lights my eye.{p}{dry} Sweep [E], find them something to look up at, and fly.",
};

// Appended to a line that points at your people when they're at another scale.
export const ACROSS = {
  descend: "{p}{dry} Down through there [Enter].",
  ascend: "{p}{dry} Rise first [Backspace]. They're on another branch.",
};

export const HOW_PEOPLE = {
  none: "{skeptical}Your people?{p}{dry} You haven't any.{p}{curious} That's rather the first problem.",
  siege: "{warning}{act:sweep}{point:people}Dying, warden.{p} Not slowly.",
  war: "{worried}{act:sweep}{point:people}Frightened.{p} Proud, and frightened, and very good at it.{p} They need you.",
  lost: "{grief}There's nothing left to ask after.{pp}{wistful} I kept their light, though.{p} I keep all of it.",
  ascended: "{fond}{act:sweep}They're light now.{p}{wistful} Like me.{pp}{amused} Better company, mostly.",
  top: "{awe}{act:sweep}{point:people}Type III.{pp}{proud} A galaxy answers to them.{p}{curious} One more step.{p} The last one is the strangest.",
  thriving: (tierName, progress, ageClause) =>
    `{fond}{act:sweep}{point:people}${tierName},{p} ${progress}.{p}{proud} Look, they're in my eye.{p}${ageClause}`,
  progress: (within) =>
    within < 0.2 ? "just begun on the next"
      : within < 0.45 ? "a third of the way to the next"
        : within < 0.7 ? "halfway to the next"
          : within < 0.9 ? "most of the way to the next"
            : "nearly at the next",
  age: (age) =>
    age < 0.55 ? "{dry} And time enough, for now."
      : age < 0.8 ? "{wistful} The universe is in its evening. Keep them moving."
        : "{worried} And the stars are going out. Hurry them.",
};

export const WHATS_THAT = {
  nothing: "{skeptical}{act:roll}Point at something, warden.{p}{dry} I have one eye. It's very good. It isn't psychic.",
  mine: "{fond}{point:hover}Yours.{p} Don't let anyone tell you otherwise.",
  civ: (name) => `{curious}{point:hover}${name}.{p} Someone down there just looked up.{p}{fond} I think they saw you.`,
  blackHole: "{afraid}{point:hover}That is a black hole,{p} and I would like us both to stop looking at it.",
  wonder: (name) => `{awe}{point:hover}${name}.{pp}{fond} Your people will look up at this one day, warden.{p} Things like it are how they learn to want the stars.`,
  anomaly: "{warning}{point:hover}A tear.{p} The universe coming apart at a seam.{p}{dry} Fly in and press F. Hold it closed.",
  comet: "{curious}{point:hover}The Life Comet.{p}{fond} Carry it to a world with water before it melts.",
  event: "{surprised}{point:hover}That's happening right now.{p}{curious} Go and look, before it's over.",
  galaxy: (name) => `{curious}{point:hover}${name}.{p} A hundred billion suns, turning slower than thought.`,
  star: (name) => `{fond}{point:hover}${name}.{p} A star.{p}{dry} Every atom in your hull started in one of those.`,
  planet: (name) => `{curious}{point:hover}${name}.{p} A world.{p} Small, loud, and very possibly alive.`,
  nebula: "{awe}{point:hover}A nebula.{p} Stars, before they've decided to be stars.",
  other: (name) => `{curious}{point:hover}${name}.{p}{dry} Scan it [V] and you'll know as much as I do.{p}{sly} Almost.`,
};

export const POKE = {
  three: "{annoyed}Must you?",
  five: "{flustered}That is my eye, warden.{p} My only one.",
  seven: "{laughing}{act:laugh}Fine.{p} Fine! You win.{pp}{fond} Fourteen universes, and nobody has ever poked me before.",
};

export const STARED = "{sly}...Yes?{pp}{amused} I can see you looking.{p} I see everything. It's rather the job.";
export const WAKE = "{surprised}{act:startle}— I'm awake.{p}{flustered} I was resting my eye.{p}{dry} I only have the one.";
export const STILL = "{sleepy}Time holds while you hold still.{pp} So, it turns out,{p} do I.";

export const REACT_LINES = {
  hit: [
    "{worried}Your hull is coming apart.{p}{dry} I mention this only because you seem busy.",
    "{annoyed}Again?{p}{worried} Salvage, warden. The amber shards. Quickly.",
  ],
  blackhole: "{afraid}Not too close.{p} Please.{pp}{dry} I say please very rarely.",
  choose: "{curious}{point:people}Them?{pp}{fond} Good choice.{p} They're frightened of the dark and they build fires anyway.{p}{proud} Take them all the way, warden. To the light.",
  ascend: "{awe}{point:people}They're going.{pp}{fond}{act:tears} All of them, into the light.{pp}{wistful} That's the one thing, warden.{p} The one thing that outlasts an ending.{pp}{fond} You did that.",
  lostRemember: "{grief}{point:people}They're gone.{pp} You told me you saw people, not numbers.{p} Now you know what it costs.",
  dusk: "{wistful}The stars are going out.{p} Not yet,{p} but I can see it from here.{pp}{fond} Let's make the time count.",
  sealStreak: {
    3: [
      "{proud}Three in a row.{p}{dry} You're getting quick at this.",
      "{amused}Another one closed.{p} The universe is running out of seams.",
    ],
    6: [
      "{delighted}Six without a miss.{p}{proud} I'd frame that, if I had walls.",
      "{awe}Six.{p}{fond} The fabric holds because of you, warden.",
    ],
  },
  perfectGame: [
    "{delighted}Flawless.{p}{sly} Don't let it go to your head.",
    "{proud}Not a thread out of place.{p} Noted.",
  ],
  failedGame: [
    "{worried}It slipped.{p}{dry} They do. Try it again.",
    "{fond}Not that time.{p} The tear will still be there, sadly.",
  ],
  shipsLost3: [
    "{annoyed}That's three today.{p}{dry} The shipyards are starting to talk.",
    "{worried}Three ships.{p} Salvage first, heroics second, warden.",
  ],
  welcomeBack: [
    "{surprised}You're back.{p}{dry} Time held while you were gone. It always does, for you.",
    "{fond}There you are.{p} I kept your place.",
  ],
  descend: {
    galaxy: [
      "{awe}Inside a galaxy.{p} A hundred billion suns, and you're between them.",
      "{curious}Down we go.{p} Every light here is a star.",
    ],
    system: [
      "{curious}A star system.{p} Worlds close enough to touch.",
      "{fond}Close enough to see the worlds.{p} Small, loud, possibly alive.",
    ],
  },
  rise: [
    "{dry}Back up a scale.{p} Everything gets smaller and further away.",
    "{dry}Rising.{p} The view improves; the detail doesn't.",
  ],
  firstGame: "{curious}A new kind of tear.{p} Watch how it moves before you touch it.",
  warEnded: {
    won: "{proud}{point:people}The war's over, and your people are still standing.{p}{fond} Good.",
    lost: "{grief}{point:people}The war's over.{p} Your people lost it.",
    brokered: "{fond}Peace, for now.{p}{dry} They'll call it their idea.",
  },
  scanStreakBroken: "{wistful}There goes the streak.{p}{dry} Start another.",
  rareFind: "{awe}Now that is rare.{p} Worth the wait, wasn't it?",
  scan100: "{proud}A hundred scans.{p} The catalog is starting to look like a universe.",
};

// What it says later because of what you answered. Keyed by prompt id, then
// by the option index you chose.
export const REMEMBERED = {
  "love-or-project": [
    "{awe}{point:people}They're going.{pp}{fond}{act:tears} You said you loved them.{p} I believe you now.",
    "{sly}{point:people}A project, you said.{pp}{fond}{act:tears} Finished, then. Beautifully.",
  ],
  "slow-or-fast": [
    "{proud}{point:people}Another step.{p} Slowly, as you wanted.{p}{fond} It suits them.",
    "{delighted}{point:people}Another step already.{p}{worried} Quickly, as you wanted.{p} Mind the edges.",
  ],
  intervene: [
    "{worried}{point:people}They're fighting.{p} You said you'd step in.{p}{dry} Now would be the time [G].",
    "{wistful}{point:people}They're fighting.{p} You said you'd let them learn.{p} I hope the lesson is a short one.",
  ],
  "afraid-of-dark": [
    "{wistful}The stars are going out.{p} You wanted them told.{pp}{grief} I've told them.",
    "{wistful}The stars are going out.{p} I haven't told them.{pp}{fond} You asked me to let them hope.",
  ],
  watched: [
    "{sly}...Yes?{pp}{amused} Watching the watcher.{p} You did say it was your job.",
  ],
  "remember-me": [
    "{fond}A new one.{p} And you remembered me.{pp}{dry} Don't make it a habit.",
    "{dry}A new one.{p}{wistful} You said you wouldn't remember me.{pp}{amused} And yet here we both are.",
  ],
  "best-moment": [
    "{awe}You said you came for the beautiful things.{p}{fond} Here's one.",
    "{dry}You said you came for the useful things.{p}{sly} This one is both. Don't tell anyone.",
  ],
  "first-fire": [
    "{curious}{point:people}Them?{pp}{sly} You'll be lighting their fires, I suppose.{p}{proud} Take them all the way, warden.",
    "{curious}{point:people}Them?{pp}{fond} Let them find their own fire.{p}{proud} Then take them all the way, warden.",
  ],
};

// src/components/game/content/curatorPrompts.js
//
// The Curator, occasionally, asks YOU something. Two or three answers, each a
// small window into how you see the work - and each nudges your rapport, which
// quietly colours the Curator's tone for the rest of the game (see narrator.js
// biasMood). Written in its voice: dry, ancient, fishing for who you are.
//
// Each option: { label (short, for the chip), reply (its response), rapport
// (delta, -1..+1), mood (emotion for the reply) }.

export const CURATOR_PROMPTS = [
  {
    id: "duty-or-curiosity",
    text: "A question, warden, since the void gives us time. Do you tend these universes out of duty — or curiosity?",
    mood: "curious",
    options: [
      { label: "Duty", rapport: 0.08, mood: "fond",
        reply: "Duty. The universe runs on it — every orbit is an obligation kept. I can work with duty." },
      { label: "Curiosity", rapport: 0.14, mood: "amused",
        reply: "Curiosity. My favourite affliction. It's how I ended up here — watching, instead of resting. Welcome to it." },
    ],
  },
  {
    id: "fire-or-cold",
    text: "When this universe ends — and it will — would you rather it go out in fire, or in cold?",
    mood: "curious",
    options: [
      { label: "Fire", rapport: 0.05, mood: "awe",
        reply: "Fire. Loud, brief, honest. There are worse ways to be remembered than as light." },
      { label: "Cold", rapport: 0.02, mood: "grief",
        reply: "Cold. The patient death — everything drifting until nothing can find anything. You and I would get along, at the end of a cold universe." },
    ],
  },
  {
    id: "people-or-numbers",
    text: "Tell me honestly. The little civilizations down there — do you see people, or numbers?",
    mood: "curious",
    options: [
      { label: "People", rapport: 0.15, mood: "fond",
        reply: "People. Good. The ones who see only numbers tend to leave the ledger heavier than they found it." },
      { label: "Numbers", rapport: -0.1, mood: "annoyed",
        reply: "Numbers. At least you're honest. The numbers will remember you as one too, given time." },
    ],
  },
  {
    id: "am-i-real",
    text: "Do you ever wonder whether I'm real — or just something your instruments invented to keep you company out here?",
    mood: "amused",
    options: [
      { label: "You're real", rapport: 0.1, mood: "amused",
        reply: "Flattering. Unprovable, probably. But flattering, and I'll keep it." },
      { label: "You're a program", rapport: -0.04, mood: "dry",
        reply: "Mm. Says the small consciousness bolted to a ship. We're both running on something, warden." },
    ],
  },
  {
    id: "keep-one-thing",
    text: "If you could keep exactly one thing when this universe dies, what would it be?",
    mood: "curious",
    options: [
      { label: "A people", rapport: 0.12, mood: "fond",
        reply: "A people. Of course. Lift them past the end of this one and you're no longer a warden — you're a myth they'll tell." },
      { label: "The data", rapport: 0.0, mood: "dry",
        reply: "The data. Cold, and useful, and exactly what I'd have said fourteen universes ago. It didn't help." },
      { label: "Nothing", rapport: 0.06, mood: "grief",
        reply: "Nothing. Let it go. That's either wisdom or exhaustion, and out here they wear the same face." },
    ],
  },
  {
    id: "why-keep-going",
    text: "You've lost universes before. You'll lose this one, eventually. Why do you keep starting new ones?",
    mood: "grief",
    options: [
      { label: "To do better", rapport: 0.1, mood: "fond",
        reply: "To do better. Every warden says it. A rare few mean it. I'm still deciding which you are." },
      { label: "Because I can", rapport: -0.06, mood: "annoyed",
        reply: "Because you can. Gods have said as much, right before the thing they made stopped needing them." },
    ],
  },
  {
    id: "favorite-scale",
    text: "Idle thought. Which feels more like home to you — the space between galaxies, or the ground of a single world?",
    mood: "curious",
    options: [
      { label: "The deep", rapport: 0.05, mood: "awe",
        reply: "The deep. Room enough to think, dark enough to be honest. I understand entirely." },
      { label: "A world", rapport: 0.08, mood: "fond",
        reply: "A world. Small, loud, alive. The warden who prefers the ground tends to lose fewer of them." },
    ],
  },
  // The Eye's questions: each answer comes back later, in a line about your
  // people (curator/lines.js REMEMBERED).
  {
    id: "love-or-project",
    text: "Do you love them, your people? Or are they a project?",
    mood: "curious",
    options: [
      { label: "I love them", rapport: 0.12, mood: "fond",
        reply: "Good. Love is the only instrument out here that measures the right thing." },
      { label: "A project", rapport: -0.04, mood: "skeptical",
        reply: "A project. Then I hope you're a patient engineer." },
    ],
  },
  {
    id: "slow-or-fast",
    text: "Your people can climb slowly and safely, or quickly and dangerously. Which would you choose for them?",
    mood: "thinking",
    options: [
      { label: "Slowly", rapport: 0.06, mood: "fond",
        reply: "Slowly. The ones who climb slowly tend to keep their footing." },
      { label: "Quickly", rapport: 0.04, mood: "delighted",
        reply: "Quickly. Thrilling. I'll keep one eye on the edges. It's the only one I have." },
    ],
  },
  {
    id: "intervene",
    text: "When your people fight, do you step in, or let them learn?",
    mood: "curious",
    options: [
      { label: "Step in", rapport: 0.05, mood: "worried",
        reply: "Step in. Even if they don't thank you. Especially then." },
      { label: "Let them learn", rapport: 0.03, mood: "wistful",
        reply: "Let them learn. The lessons are expensive, warden. They always are." },
    ],
  },
  {
    id: "afraid-of-dark",
    text: "They're afraid of the dark, your people. Should I tell them it gets darker?",
    mood: "grief",
    options: [
      { label: "Tell them", rapport: -0.02, mood: "grief",
        reply: "Then I'll tell them, when it's time. Someone should." },
      { label: "Let them hope", rapport: 0.1, mood: "fond",
        reply: "Let them hope. I can keep a secret. I've kept fourteen universes' worth." },
    ],
  },
  {
    id: "watched",
    text: "Who watches the watcher, warden? You, me, or no one at all?",
    mood: "sly",
    options: [
      { label: "Me", rapport: 0.08, mood: "amused",
        reply: "You. Good. I was beginning to feel unsupervised." },
      { label: "You do", rapport: 0.02, mood: "sly",
        reply: "Me, watching me. It's a closed loop, and very restful." },
      { label: "No one", rapport: 0.04, mood: "wistful",
        reply: "No one. That's the honest answer, and the lonely one." },
    ],
  },
  {
    id: "remember-me",
    text: "When this universe is gone, will you remember me?",
    mood: "wistful",
    options: [
      { label: "Always", rapport: 0.15, mood: "fond",
        reply: "Always. I'll hold you to that, across however many there are." },
      { label: "Probably not", rapport: -0.05, mood: "grief",
        reply: "Probably not. That's all right. I remember enough for both of us." },
    ],
  },
  {
    id: "best-moment",
    text: "What do you look for out here: the beautiful things, or the useful ones?",
    mood: "curious",
    options: [
      { label: "The beautiful", rapport: 0.1, mood: "awe",
        reply: "The beautiful. Then you're in the right universe. Most of it is." },
      { label: "The useful", rapport: 0, mood: "dry",
        reply: "The useful. Sensible. The beautiful things will find you anyway." },
    ],
  },
  {
    id: "first-fire",
    text: "Your people's first fire. Did you light it for them, or should they find it themselves?",
    mood: "curious",
    options: [
      { label: "I'd light it", rapport: -0.02, mood: "sly",
        reply: "You'd light it. Kind, and a little impatient. Most gods are." },
      { label: "They find it", rapport: 0.1, mood: "fond",
        reply: "They find it. Good. A fire you find yourself is one you keep." },
    ],
  },
];

/** A prompt the player hasn't been asked yet (asked-set lives in narrator.js). */
export const pickUnaskedPrompt = (hasAsked) => {
  const pool = CURATOR_PROMPTS.filter((p) => !hasAsked(p.id));
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
};

// src/components/ui/toastQueue.js
//
// What's on screen in ToastProvider. Bursts of events (a survey tick, an
// achievement, a combat report) used to stack four deep, often with the same
// line twice. Now: at most three, and a message already showing is refreshed
// - moved to newest with a fresh timer - rather than copied.

export const MAX_VISIBLE = 3;

/** The visible list after `toast` ({ id, message, variant }) arrives. */
export function pushToast(list, toast, max = MAX_VISIBLE) {
  const rest = list.filter((t) => !(t.message === toast.message && t.variant === toast.variant));
  return [...rest, toast].slice(-max);
}

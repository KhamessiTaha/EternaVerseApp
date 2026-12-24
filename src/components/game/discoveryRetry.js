// src/components/game/discoveryRetry.js
//
// The retry queue for discoveries that failed to submit (offline, a 5xx).
//
// Why this exists: the old queue re-sent a batch of 20 as a unit and, on
// failure, put the whole batch back at the front. One discovery the server
// could never accept (the star/planet schema bug was exactly this) then
// failed every batch it was in, forever, and blocked every good discovery
// queued behind it for the rest of the session.
//
// Now: a failed batch is split and each item retried on its own, so good
// ones get through; a single item is dropped after MAX_ATTEMPTS failures, or
// at once on a 4xx (the server has said no - asking again won't change it).
// Re-sends stay harmless because the server dedups by id.

export const MAX_ATTEMPTS = 5;
export const BATCH_SIZE = 20;

/** Queue entry for a fresh discovery. */
export const queued = (discovery) => ({ discovery, attempts: 0 });

const isPermanent = (err) => {
  const status = err?.response?.status;
  return status >= 400 && status < 500;
};

/**
 * Send up to BATCH_SIZE queued discoveries. Mutates `queue` (an array of
 * `queued()` entries): sent and dropped entries leave it, failures stay at
 * the front with their attempt count raised.
 *
 * @returns {Promise<{ results: object[], dropped: object[] }>} every
 *   successful response, and the discoveries given up on.
 */
export async function flushPending(queue, submit) {
  const batch = queue.splice(0, BATCH_SIZE);
  if (batch.length === 0) return { results: [], dropped: [] };

  try {
    return { results: [await submit(batch.map((e) => e.discovery))], dropped: [] };
  } catch (err) {
    if (batch.length === 1) return requeue(queue, batch, [err]);
  }

  // The batch failed: find out which ones, without letting them block the rest.
  const results = [];
  const failed = [];
  const errors = [];
  for (const entry of batch) {
    try {
      results.push(await submit([entry.discovery]));
    } catch (err) {
      failed.push(entry);
      errors.push(err);
    }
  }
  const { dropped } = requeue(queue, failed, errors);
  return { results, dropped };
}

function requeue(queue, entries, errors) {
  const keep = [];
  const dropped = [];
  entries.forEach((entry, i) => {
    const attempts = entry.attempts + 1;
    if (isPermanent(errors[i]) || attempts >= MAX_ATTEMPTS) dropped.push(entry.discovery);
    else keep.push({ ...entry, attempts });
  });
  queue.unshift(...keep);
  return { results: [], dropped };
}

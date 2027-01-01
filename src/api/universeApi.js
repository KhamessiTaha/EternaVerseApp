import axios from "axios";

const API_URL = `${import.meta.env.VITE_API_URL}/universe`;

// Get the auth token from localStorage
const getAuthHeaders = () => {
  const token = localStorage.getItem("token");
  return {
    headers: {
      Authorization: token ? `Bearer ${token}` : ""
    }
  };
};

// Create a new universe
export const createUniverse = async (universeData) => {
  try {
    const res = await axios.post(API_URL, universeData, getAuthHeaders());
    return res.data.universe;
  } catch (error) {
    console.error(
      "Error creating universe:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// Get a single universe by id
export const getUniverse = async (universeId) => {
  try {
    const res = await axios.get(`${API_URL}/${universeId}`, getAuthHeaders());
    return res.data.universe;
  } catch (error) {
    console.error(
      "Error fetching universe:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// The main menu's one call: the account's universe (a light summary, or null)
// and the universes the Warden remembers.
export const getCurrentUniverse = async () => {
  const res = await axios.get(`${API_URL}/current`, getAuthHeaders());
  return { universe: res.data.universe ?? null, fallen: res.data.fallen || [] };
};

// Let the universe go: it ends now. Returns the ended universe for its end
// card. Safe to retry.
export const giveUpUniverse = async (universeId) => {
  const res = await axios.post(`${API_URL}/${universeId}/give-up`, {}, getAuthHeaders());
  return res.data.universe;
};

// Delete universe by ID
export const deleteUniverse = async (universeId) => {
  try {
    const res = await axios.delete(`${API_URL}/${universeId}`, getAuthHeaders());
    return res.data;
  } catch (error) {
    console.error(
      "Error deleting universe:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// Report travel: the universe advances one step per 3,000 u of galactic flight
// (travel is the clock). `travel` is { odometer, position, epoch };
// playerPosition drives where new anomalies spawn.
export const simulateUniverse = async (universeId, playerPosition, travel) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/simulate`,
      { playerPosition, travel },
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.error(
      "Error simulating universe:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// The last report of a session, sent as the page goes away: a keepalive fetch
// outlives the tab where an axios request would be cancelled. Best effort -
// the local record (travelStore) covers it if this never lands.
export const reportTravelKeepalive = (universeId, playerPosition, travel) => {
  try {
    const token = localStorage.getItem("token");
    fetch(`${API_URL}/${universeId}/simulate`, {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json", Authorization: token ? `Bearer ${token}` : "" },
      body: JSON.stringify({ playerPosition, travel }),
    }).catch(() => {});
  } catch {
    // never throws: this runs inside pagehide
  }
};

// Resolve any anomaly - field, flare or surge tear; the server tells them
// apart by id. accuracy (0-100) is the minigame performance grade that
// scales the reward server-side.
export const resolveAnomaly = async (universeId, anomalyId, accuracy) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/resolve-anomaly`,
      { anomalyId, accuracy },
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.error(
      "Error resolving anomaly:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// Record scan discoveries (batch). Server dedups and computes research
// value; duplicates in the response are normal after retries.
export const submitDiscoveries = async (universeId, discoveries) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/discoveries`,
      { discoveries },
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.error(
      "Error submitting discoveries:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// Ask the server to open a surge (a ring of awake tears) around (x, y).
// reason "cascade" (a Cascade Failure situation) skips the minute-long gap
// between surges; "dev" does too, for admins. Throws when refused.
export const requestSurge = async (universeId, { x, y, count, reason } = {}) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/surge`,
      { x, y, count, reason },
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.error(
      "Error requesting surge:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// Claim a live cosmic event reward (supernova/comet/derelict) - the server
// rate-limits per event kind.
export const claimEventReward = async (universeId, kind) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/event-reward`,
      { kind },
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.error(
      "Error claiming event reward:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// The Life Comet struck a world: ask the server to seed life there. A refusal
// (cap, cooldown, a world already seeded) is a 400 carrying the reason.
export const seedLife = async (universeId, payload) => {
  const res = await axios.post(`${API_URL}/${universeId}/seed-life`, payload, getAuthHeaders());
  return res.data;
};

// Commit to (or clear) a build-identity doctrine. Server-authoritative.
export const setDoctrine = async (universeId, doctrine) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/doctrine`,
      { doctrine },
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.error("Error setting doctrine:", error.response?.data || error.message);
    throw error;
  }
};

// Register the loss of the player's vessel - the death penalty. The server
// applies a stability hit + time-skip and returns the drifted universe.
export const registerVesselLost = async (universeId) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/vessel-lost`,
      {},
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.error("Error registering vessel loss:", error.response?.data || error.message);
    throw error;
  }
};

// Claim a completed mission. The server validates completion against live
// universe state and issues a replacement objective.
export const claimMission = async (universeId, missionId) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/claim-mission`,
      { missionId },
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.error(
      "Error claiming mission:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// Admin dev/test actions. The server re-checks the admin flag against the
// database on every call - these 404 for regular players.
export const devAction = async (universeId, action, payload = {}) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/dev/${action}`,
      payload,
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.error(
      `Error in dev action ${action}:`,
      error.response?.data || error.message
    );
    throw error;
  }
};

// First Contact action (observe / uplift / pacify). Costs, rewards, and the
// uplift backfire roll are all server-side; the response carries the updated
// universe plus an outcome message for the panel.
export const contactCivilization = async (universeId, civId, action) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/contact-civilization`,
      { civId, action },
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.error(
      "Error contacting civilization:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// Answer a civilization's petition. optionId is one of the petition's options.
export const respondPetition = async (universeId, civId, petitionId, optionId) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/respond-petition`,
      { civId, petitionId, optionId },
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.error(
      "Error responding to petition:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// Get the ML predictor's risk forecast (stability, anomaly emergence,
// end-condition risks, action priorities) for the Chronicle's threat panel.
export const getPredictions = async (universeId) => {
  try {
    const res = await axios.get(`${API_URL}/${universeId}/predictions`, getAuthHeaders());
    return res.data.predictions;
  } catch (error) {
    console.error(
      "Error fetching predictions:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// Purchase a ship upgrade with research points. The server validates cost,
// level cap, and balance - the client only names the track.
export const purchaseUpgrade = async (universeId, track) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/upgrade`,
      { track },
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.error(
      "Error purchasing upgrade:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// Report destroyed civilization vessels. The server owns the consequences:
// how far that people's regard falls, and whether a war tips because you
// broke a siege.
export const reportWarStrike = async (universeId, civId, kills, defendingCivId) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/war-strike`,
      { civId, kills, defendingCivId },
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.error(
      "Error reporting war strike:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// Report bombardment runs the player failed to stop. The server decides what
// they cost the world below - and whether it survives them at all.
export const reportBombardment = async (universeId, civId, runs, attackerCivId) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/bombard`,
      { civId, runs, attackerCivId },
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.error(
      "Error reporting bombardment:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// Harvest matter from a cosmic source. The server owns the era gate - it knows
// whether this universe has forged gold yet - so it decides the yield and we
// only report where we were and how well we did.
export const reportHarvest = async (universeId, source, grade) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/harvest`,
      { source, grade },
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.warn("Harvest failed:", error.response?.data || error.message);
    return { ok: false };
  }
};

// The board for one seed: same cosmos, different wardens. Ranked by
// ascensions, then peoples saved, then final age - see backend
// utils/leaderboard.js for why age comes last.
export const getSeedLeaderboard = async (code) => {
  try {
    const res = await axios.get(`${API_URL}/leaderboard/${code}`, getAuthHeaders());
    return res.data.board || [];
  } catch (error) {
    console.warn("Leaderboard fetch failed:", error.response?.data || error.message);
    return [];
  }
};

// Raise an artifact - the one thing the player builds. The server owns the
// cost and the placement cap; we send where we are and what we're making.
export const placeArtifact = async (universeId, payload) => {
  try {
    const res = await axios.post(`${API_URL}/${universeId}/artifact`, payload, getAuthHeaders());
    return res.data;
  } catch (error) {
    return { ok: false, error: error.response?.data?.error || "Failed to raise artifact" };
  }
};

// Prune old resolved anomalies from the universe document
export const cleanupAnomalies = async (universeId, keepRecentMinutes = 60) => {
  try {
    const res = await axios.post(
      `${API_URL}/${universeId}/cleanup-anomalies`,
      { keepRecentMinutes },
      getAuthHeaders()
    );
    return res.data;
  } catch (error) {
    console.error(
      "Error cleaning up anomalies:",
      error.response?.data || error.message
    );
    throw error;
  }
};

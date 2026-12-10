/* ============================================================
   Storage layer.

   localStorage is the primary store. Some Chromium Linux setups
   (and strict privacy modes) throw a SecurityError for file://
   pages. Instead of breaking saving, we detect that once and keep
   working in memory for the session, while telling the player.
   ============================================================ */

const memory = new Map();
let backend = "unknown";

function detect() {
  if (backend !== "unknown") return backend;
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      backend = "memory";
      return backend;
    }
    const probe = "__island_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    backend = "local";
  } catch {
    backend = "memory";
    if (typeof console !== "undefined") {
      console.warn(
        "[Island Survivor] localStorage is blocked here (common for file:// pages). " +
          "Saving works for this session only; serve the folder over http:// for permanent saves.",
      );
    }
  }
  return backend;
}

export const storage = {
  /** true when writes survive a reload */
  get persistent() {
    return detect() === "local";
  },

  get backend() {
    return detect();
  },

  getItem(key) {
    if (detect() === "local") {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return memory.has(key) ? memory.get(key) : null;
      }
    }
    return memory.has(key) ? memory.get(key) : null;
  },

  /** returns true when the value is persisted beyond this session */
  setItem(key, value) {
    if (detect() === "local") {
      try {
        window.localStorage.setItem(key, value);
        return true;
      } catch {
        // quota exceeded or access revoked mid-session
        backend = "memory";
        console.warn("[Island Survivor] localStorage write failed; continuing in memory.");
      }
    }
    memory.set(key, value);
    return false;
  },

  removeItem(key) {
    memory.delete(key);
    if (detect() === "local") {
      try {
        window.localStorage.removeItem(key);
      } catch {
        /* ignore */
      }
    }
  },

  /** test hook: forget any cached detection */
  _reset() {
    backend = "unknown";
    memory.clear();
  },
};

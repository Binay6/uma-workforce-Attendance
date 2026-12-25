/**
 * FILE GUIDE: Pure request coordination primitives for stale-response prevention, duplicate actions and
 * ordered location updates. The React hooks and tests share these helpers.
 */

/** A monotonically increasing generation prevents an older asynchronous response
 * from replacing data belonging to a newer filter, user or request. */
export function createRequestGate() {
  let generation = 0;
  return {
    next: () => ++generation,
    isCurrent: (ticket) => ticket === generation,
    invalidate: () => {
      generation += 1;
    },
  };
}

/** Unlike React state, this lock changes synchronously. Two quick clicks in the
 * same render cannot both enter an attendance mutation. */
export function createActionLock() {
  let held = false;
  return {
    acquire() {
      if (held) return false;
      held = true;
      return true;
    },
    release() {
      held = false;
    },
  };
}

/** Serialize location writes and clears, even when one fails. This complements
 * the backend revision guard; a failed POST must not stop a queued DELETE. */
export function createSerialQueue() {
  let tail = Promise.resolve();
  return (task) => {
    const result = tail.then(task);
    tail = result.catch(() => {});
    return result;
  };
}

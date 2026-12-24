// How many treats this visitor has fed the duck. It's kept in their own
// browser, so it's still there next time, and nobody else's is counted.

const KEY = 'treats-fed'
let here = 0 // used on its own if storage is blocked

export function treatsFed() {
  try {
    const saved = Number(localStorage.getItem(KEY))
    if (Number.isSafeInteger(saved) && saved > here) here = saved
  } catch {
    // storage blocked: it counts from zero each visit
  }
  return here
}

/** One more. Returns the new total. */
export function addTreat() {
  here = treatsFed() + 1
  try {
    localStorage.setItem(KEY, String(here))
  } catch {
    // as above
  }
  return here
}

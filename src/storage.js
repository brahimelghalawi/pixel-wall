// localStorage can throw (Safari private mode, disabled cookies, sandboxed iframes…).
// These helpers make it optional: the app keeps working, it just doesn't remember.

export function readStorage(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // storage unavailable: ignore
  }
}

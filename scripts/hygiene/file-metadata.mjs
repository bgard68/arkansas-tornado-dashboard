// Limits on what a file is, regardless of what it says: its git mode and its size.

const DEFAULT_SIZE_LIMIT = 1024 * 1024;
const DATA_FILE = /^(data\/tornado-data|assets\/data\/tornado-data-(la|ms|mo|ok|tn))\.js$/;
const DATA_SIZE_LIMIT = 4 * 1024 * 1024;
/** Texas has more than twice the tornadoes and the counties of any other state here. */
const TEXAS_FILE = "assets/data/tornado-data-tx.js";
const TEXAS_SIZE_LIMIT = 8 * 1024 * 1024;

function sizeLimit(path) {
  if (path === TEXAS_FILE) return TEXAS_SIZE_LIMIT;
  return DATA_FILE.test(path) ? DATA_SIZE_LIMIT : DEFAULT_SIZE_LIMIT;
}

const SYMLINK = "120000";
const SUBMODULE = "160000";
const EXECUTABLE = "100755";

export function checkMode(path, mode) {
  if (mode === SYMLINK || mode === SUBMODULE) return [{ rule: "symlink-or-submodule" }];
  // Git on Linux and macOS skips a hook that is not executable, with only a hint.
  if (path.startsWith(".githooks/") && mode !== EXECUTABLE) return [{ rule: "hook-not-executable" }];
  return [];
}

export function checkSize(path, bytes) {
  return bytes.length > sizeLimit(path) ? [{ rule: "file-too-large" }] : [];
}

// Limits on what a file is, regardless of what it says: its git mode and its size.

const DEFAULT_SIZE_LIMIT = 1024 * 1024;
const SIZE_LIMITS = new Map([["data/tornado-data.js", 4 * 1024 * 1024]]);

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
  const limit = SIZE_LIMITS.get(path) ?? DEFAULT_SIZE_LIMIT;
  return bytes.length > limit ? [{ rule: "file-too-large" }] : [];
}

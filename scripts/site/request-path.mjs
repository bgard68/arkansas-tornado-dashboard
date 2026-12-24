// Turns the target of an HTTP request into the name of a site file, or refuses it.

// Control characters (NUL included), the Windows separator, and the colon that
// starts a drive or an NTFS stream. No site file has any of them in its name.
const FORBIDDEN_CHARACTER = /[\p{Cc}\\:]/u;

function decodeOnce(text) {
  try {
    return decodeURIComponent(text);
  } catch (error) {
    // A malformed escape such as "%zz" throws a URIError. The client sent it, so
    // the caller refuses the request. Anything else is rethrown.
    if (error instanceof URIError) return null;
    throw error;
  }
}

/**
 * @param {string} target the request target exactly as received
 * @returns {string | null} a path relative to the project, or null when the target is
 *   malformed. The file may not exist, or may not be part of the site.
 */
export function parseRequestPath(target) {
  if (!target.startsWith("/")) return null;
  const decoded = decodeOnce(target.split("?", 1)[0]);
  if (decoded === null || FORBIDDEN_CHARACTER.test(decoded)) return null;

  const path = decoded === "/" ? "index.html" : decoded.slice(1);
  // Covers ".", "..", every dotfile, and the empty segment in "//" or a trailing "/".
  return path.split("/").some((segment) => segment === "" || segment.startsWith(".")) ? null : path;
}

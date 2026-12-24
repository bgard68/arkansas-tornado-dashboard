// What the site consists of. The deployment copies these and the local server
// serves only these, so both show the same site.
//
// .github/workflows/pages.yml states the same thing as its deployment trigger.
// tests/repo/site.test.mjs fails if the two, or index.html, disagree.

export const SITE_PATHS = ["index.html", "assets", "vendor", "data/tornado-data.js"];

/** Markdown inside a site folder is a note for developers. It is not published. */
export const isDocument = (path) => /\.md$/i.test(path);

const app = require("../dist/app").default;

/**
 * Vercel rewrites /api/(.*) to this function and keeps the original request URL,
 * so the Express app can be invoked directly with the standard Node req/res pair.
 */
module.exports = (req, res) => app(req, res);

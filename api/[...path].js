// Vercel catch-all serverless entry for Odette's Express API.
module.exports = require('../server/index');

// Binary image uploads are parsed by Express's route-level express.raw middleware.
module.exports.config = { api: { bodyParser: false } };

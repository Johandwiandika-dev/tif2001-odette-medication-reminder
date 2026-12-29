const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

function parsePagination(query = {}) {
  const parsedPage = Number.parseInt(query.page, 10);
  const parsedLimit = Number.parseInt(query.limit, 10);
  const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const limit = Number.isInteger(parsedLimit) && parsedLimit > 0
    ? Math.min(MAX_LIMIT, parsedLimit)
    : DEFAULT_LIMIT;
  return { page, limit };
}

module.exports = { DEFAULT_LIMIT, MAX_LIMIT, parsePagination };

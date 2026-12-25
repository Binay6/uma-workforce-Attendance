/**
 * FILE GUIDE: Central HTTP error translation. Return safe messages to clients and map expected
 * validation, uniqueness and concurrency conflicts without leaking sensitive internals.
 */

/** Translate expected domain, JSON and database failures into stable HTTP errors.
 * Do not log request bodies, GPS, credentials, Mongo connection strings or images. */
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.code === 11000 || err.name === 'VersionError') {
    return res
      .status(409)
      .json({ message: 'Duplicate or concurrent update. Refresh and try again.' });
  }
  if (['ValidationError', 'CastError'].includes(err.name) || err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid input.' });
  }
  if (err.type === 'entity.too.large')
    return res.status(413).json({ message: 'Request too large.' });
  if (err.status >= 400 && err.status < 500)
    return res.status(err.status).json({ message: err.message });
  console.error('API error', { name: err.name, code: err.code });
  return res.status(500).json({ message: 'Server error. Check API logs.' });
}

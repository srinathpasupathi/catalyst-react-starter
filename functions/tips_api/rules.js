'use strict';
// Checks everything that comes in. Knows nothing about Catalyst.

const MAX_BODY_BYTES = 16 * 1024;
const MAX_TITLE = 80;   // the column has 100
const MAX_TEXT = 1000;
// Everybody can write here, so this is the brake: no more new tips than this in 24 hours.
// Requests that arrive together can pass it by a few. 0 closes the form.
const DAILY_LIMIT = 200;

class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const bad = (message) => new ApiError(400, 'invalid_input', message);

function readText(value, name, max) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > max) throw bad(`${name} must have 1 to ${max} characters`);
  return text;
}

function readTip(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw bad('Send a JSON object');
  // The browser makes a new random key for each tip. Lower case, because a unique column sees A and a as different.
  if (typeof body.key !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.key)) throw bad('key must be a UUID');
  return {
    key: body.key.toLowerCase(),
    title: readText(body.title, 'title', MAX_TITLE),
    text: readText(body.text, 'text', MAX_TEXT),
  };
}

// A ROWID is too long for a JavaScript number, so it stays text.
function readId(id) {
  if (!/^\d{1,19}$/.test(id) || BigInt(id) > 9223372036854775807n) throw new ApiError(404, 'not_found', 'No such tip');
  return id;
}

module.exports = { ApiError, DAILY_LIMIT, MAX_BODY_BYTES, readId, readTip };

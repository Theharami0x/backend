export const fail = (status, message) => Object.assign(new Error(message), { status });

// Express 4 does not catch errors thrown inside async handlers; this does.
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

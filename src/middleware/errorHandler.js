export function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.originalUrl}` });
}

export function errorHandler(err, req, res, next) { // eslint-disable-line
  if (err.code === "LIMIT_FILE_SIZE") return res.status(400).json({ message: "Image is too large (max 5 MB)" });
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ message: err.message || "Server error" });
}

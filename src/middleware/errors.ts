import type { ErrorRequestHandler } from "express";
import { DatabaseUnavailable } from "../db/client.js";
import { MongoError } from "mongodb";

export const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error?.type === "entity.parse.failed") {
    res.status(400).json({ error: "Invalid JSON" });
  } else if (error?.type === "entity.too.large") {
    res.status(413).json({ error: "Request too large" });
  } else if (error instanceof DatabaseUnavailable || error instanceof MongoError) {
    res.status(503).json({ error: "Database unavailable" });
  } else {
    res.status(500).json({ error: "Internal server error" });
  }
};


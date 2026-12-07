import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export function login(req, res) {
  const { username, password } = req.body || {};
  if (username !== env.adminUser || password !== env.adminPassword) {
    return res.status(401).json({ message: "Wrong username or password" });
  }
  const token = jwt.sign({ role: "admin", username }, env.jwtSecret, { expiresIn: "8h" });
  res.json({ token, username });
}

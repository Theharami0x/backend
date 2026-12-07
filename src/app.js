import express from "express";
import cors from "cors";
import morgan from "morgan";
import { env } from "./config/env.js";
import routes from "./routes/index.js";
import { UPLOAD_DIR } from "./utils/upload.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

const app = express();
app.set("trust proxy", true); // the website server forwards the visitor's real IP

app.use(cors({ origin: env.clientUrl }));
app.use(express.json());
app.use(morgan("dev"));

app.use("/uploads", express.static(UPLOAD_DIR));
app.use("/api", routes);

app.use(notFound);
app.use(errorHandler);

export default app;

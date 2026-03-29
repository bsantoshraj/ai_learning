import dotenv from "dotenv";
import path from "path";
// Load root .env first (shared API keys), then local .env (overrides)
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config();
import express from "express";
import cors from "cors";
import { searchRouter } from "./routes/search_lcel";

const app = express();

app.use(
  cors({
    origin: process.env.ALLOWED_ORIGIN,
  })
);

app.use(express.json());

app.use("/search", searchRouter);

const port = Number(process.env.PORT ?? 5174);
app.listen(port, () => {
  console.log(`server is now running on port ${port}`);
});

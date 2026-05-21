import "dotenv/config";
import cors from "cors";
import express from "express";
import { campaignsRouter } from "./routes/campaigns.js";
import { contactsRouter } from "./routes/contacts.js";
import { flowsRouter } from "./routes/flows.js";
import { queueRouter } from "./routes/queue.js";

const app = express();
const port = Number(process.env.PORT ?? 3333);

app.use(cors({ origin: process.env.FRONTEND_URL ?? "http://localhost:5173" }));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/contacts", contactsRouter);
app.use("/campaigns", campaignsRouter);
app.use("/flows", flowsRouter);
app.use("/queue", queueRouter);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Erro interno no servidor" });
});

app.listen(port, () => {
  console.log(`API rodando em http://localhost:${port}`);
});

import cors from "cors";
import express from "express";
import { Prisma } from "@prisma/client";
import multer from "multer";
import { campaignsRouter } from "./routes/campaigns.js";
import { contactsRouter } from "./routes/contacts.js";
import { flowsRouter } from "./routes/flows.js";
import { queueRouter } from "./routes/queue.js";

export const app = express();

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

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return res.status(409).json({ error: "Registro duplicado" });
    }

    if (err.code === "P2025") {
      return res.status(404).json({ error: "Registro nao encontrado" });
    }
  }

  if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ error: "Arquivo CSV deve ter no maximo 1 MB" });
  }

  res.status(500).json({ error: "Erro interno no servidor" });
});

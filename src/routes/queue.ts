import { Router } from "express";
import { prisma } from "../lib/prisma.js";

export const queueRouter = Router();

queueRouter.get("/", async (_req, res) => {
  const items = await prisma.sendQueue.findMany({
    orderBy: [{ scheduledAt: "asc" }, { createdAt: "asc" }],
    take: 200,
    include: {
      contact: true,
      campaign: true,
      flowExecution: { include: { flow: true } },
      flowStep: true
    }
  });

  res.json(items);
});

import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { asyncHandler } from "./asyncHandler.js";

export const queueRouter = Router();

queueRouter.get("/", asyncHandler(async (_req, res) => {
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
}));

import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { addSeconds, randomBetween } from "../utils/date.js";
import { asyncHandler } from "./asyncHandler.js";

export const campaignsRouter = Router();

campaignsRouter.get("/", asyncHandler(async (_req, res) => {
  const campaigns = await prisma.campaign.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { queueItems: true } } }
  });

  res.json(campaigns);
}));

campaignsRouter.post("/", asyncHandler(async (req, res) => {
  const { message, minDelaySeconds, maxDelaySeconds } = req.body as {
    message?: string;
    minDelaySeconds?: number;
    maxDelaySeconds?: number;
  };

  const cleanMessage = message?.trim();

  if (!cleanMessage || minDelaySeconds === undefined || maxDelaySeconds === undefined) {
    return res.status(400).json({ error: "Mensagem e delays sao obrigatorios" });
  }

  if (
    !Number.isInteger(minDelaySeconds) ||
    !Number.isInteger(maxDelaySeconds) ||
    minDelaySeconds < 0 ||
    maxDelaySeconds < minDelaySeconds
  ) {
    return res.status(400).json({ error: "Delay maximo deve ser maior ou igual ao minimo" });
  }

  const contacts = await prisma.contact.findMany({ orderBy: { createdAt: "asc" } });

  const result = await prisma.$transaction(async (tx) => {
    const campaign = await tx.campaign.create({
      data: { message: cleanMessage, minDelaySeconds, maxDelaySeconds }
    });

    let nextDate = new Date();
    const queueData = contacts.map((contact) => {
      const delay = randomBetween(minDelaySeconds, maxDelaySeconds);
      nextDate = addSeconds(nextDate, delay);

      return {
        contactId: contact.id,
        campaignId: campaign.id,
        message: cleanMessage,
        scheduledAt: nextDate
      };
    });

    if (queueData.length > 0) {
      await tx.sendQueue.createMany({ data: queueData });
    }

    return { campaign, queued: queueData.length };
  });

  res.status(201).json(result);
}));

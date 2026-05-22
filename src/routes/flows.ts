import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { addSeconds } from "../utils/date.js";
import { asyncHandler } from "./asyncHandler.js";

export const flowsRouter = Router();

flowsRouter.get("/", asyncHandler(async (_req, res) => {
  const flows = await prisma.flow.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      steps: { orderBy: { order: "asc" } },
      _count: { select: { executions: true } }
    }
  });

  res.json(flows);
}));

flowsRouter.post("/", asyncHandler(async (req, res) => {
  const { name } = req.body as { name?: string };
  const cleanName = name?.trim();

  if (!cleanName) {
    return res.status(400).json({ error: "Nome do fluxo e obrigatorio" });
  }

  const flow = await prisma.flow.create({ data: { name: cleanName } });
  res.status(201).json(flow);
}));

flowsRouter.post("/:flowId/steps", asyncHandler(async (req, res) => {
  const flowId = String(req.params.flowId);
  const { order, message, delaySeconds } = req.body as {
    order?: number;
    message?: string;
    delaySeconds?: number;
  };

  const cleanMessage = message?.trim();

  if (order === undefined || !cleanMessage || delaySeconds === undefined) {
    return res.status(400).json({ error: "Ordem, mensagem e delay sao obrigatorios" });
  }

  if (!Number.isInteger(order) || order < 1 || !Number.isInteger(delaySeconds) || delaySeconds < 0) {
    return res.status(400).json({ error: "Ordem deve ser positiva e delay deve ser zero ou maior" });
  }

  const flowExists = await prisma.flow.count({ where: { id: flowId } });

  if (flowExists === 0) {
    return res.status(404).json({ error: "Fluxo nao encontrado" });
  }

  const step = await prisma.flowStep.create({
    data: { flowId, order, message: cleanMessage, delaySeconds }
  });

  res.status(201).json(step);
}));

flowsRouter.post("/:flowId/start", asyncHandler(async (req, res) => {
  const flowId = String(req.params.flowId);

  const flow = await prisma.flow.findUnique({
    where: { id: flowId },
    include: { steps: { orderBy: { order: "asc" } } }
  });

  if (!flow) {
    return res.status(404).json({ error: "Fluxo nao encontrado" });
  }

  if (flow.steps.length === 0) {
    return res.status(400).json({ error: "Fluxo precisa ter pelo menos uma etapa" });
  }

  const contacts = await prisma.contact.findMany({ orderBy: { createdAt: "asc" } });
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    let executions = 0;
    let queued = 0;

    for (const contact of contacts) {
      const execution = await tx.flowExecution.create({
        data: { flowId, contactId: contact.id, startedAt: now }
      });

      await tx.sendQueue.createMany({
        data: flow.steps.map((step) => ({
          contactId: contact.id,
          flowExecutionId: execution.id,
          flowStepId: step.id,
          message: step.message,
          scheduledAt: addSeconds(now, step.delaySeconds)
        }))
      });

      executions += 1;
      queued += flow.steps.length;
    }

    return { executions, queued };
  });

  res.status(201).json(result);
}));

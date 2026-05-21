import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { addSeconds } from "../utils/date.js";

export const flowsRouter = Router();

flowsRouter.get("/", async (_req, res) => {
  const flows = await prisma.flow.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      steps: { orderBy: { order: "asc" } },
      _count: { select: { executions: true } }
    }
  });

  res.json(flows);
});

flowsRouter.post("/", async (req, res) => {
  const { name } = req.body as { name?: string };

  if (!name) {
    return res.status(400).json({ error: "Nome do fluxo e obrigatorio" });
  }

  const flow = await prisma.flow.create({ data: { name } });
  res.status(201).json(flow);
});

flowsRouter.post("/:flowId/steps", async (req, res) => {
  const { flowId } = req.params;
  const { order, message, delaySeconds } = req.body as {
    order?: number;
    message?: string;
    delaySeconds?: number;
  };

  if (order === undefined || !message || delaySeconds === undefined) {
    return res.status(400).json({ error: "Ordem, mensagem e delay sao obrigatorios" });
  }

  const step = await prisma.flowStep.create({
    data: { flowId, order, message, delaySeconds }
  });

  res.status(201).json(step);
});

flowsRouter.post("/:flowId/start", async (req, res) => {
  const { flowId } = req.params;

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
});

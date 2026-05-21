import "dotenv/config";
import { FlowExecutionStatus, Prisma, QueueStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { createWhatsAppProvider } from "../providers/providerFactory.js";

const intervalMs = Number(process.env.WORKER_INTERVAL_MS ?? 5000);
const provider = createWhatsAppProvider();
let running = false;

type QueueItem = Prisma.SendQueueGetPayload<{ include: { contact: true } }>;

async function updateFlowExecutionStatus(flowExecutionId: string): Promise<void> {
  const [pendingOrProcessing, failed] = await Promise.all([
    prisma.sendQueue.count({
      where: {
        flowExecutionId,
        status: { in: [QueueStatus.PENDING, QueueStatus.PROCESSING] }
      }
    }),
    prisma.sendQueue.count({
      where: { flowExecutionId, status: QueueStatus.FAILED }
    })
  ]);

  if (pendingOrProcessing > 0) {
    return;
  }

  await prisma.flowExecution.update({
    where: { id: flowExecutionId },
    data: {
      status: failed > 0 ? FlowExecutionStatus.FAILED : FlowExecutionStatus.FINISHED,
      finishedAt: new Date()
    }
  });
}

async function processQueueItem(item: QueueItem): Promise<void> {
  const locked = await prisma.sendQueue.updateMany({
    where: { id: item.id, status: QueueStatus.PENDING },
    data: { status: QueueStatus.PROCESSING, attempts: { increment: 1 }, error: null }
  });

  if (locked.count === 0) {
    return;
  }

  try {
    await provider.sendMessage(item.contact.phone, item.message);

    await prisma.sendQueue.update({
      where: { id: item.id },
      data: { status: QueueStatus.SENT, sentAt: new Date() }
    });
  } catch (error) {
    await prisma.sendQueue.update({
      where: { id: item.id },
      data: {
        status: QueueStatus.FAILED,
        error: error instanceof Error ? error.message : "Erro desconhecido"
      }
    });
  }

  if (item.flowExecutionId) {
    await updateFlowExecutionStatus(item.flowExecutionId);
  }
}

async function tick(): Promise<void> {
  if (running) {
    return;
  }

  running = true;

  try {
    const pendingMessages = await prisma.sendQueue.findMany({
      where: {
        status: QueueStatus.PENDING,
        scheduledAt: { lte: new Date() }
      },
      include: { contact: true },
      orderBy: { scheduledAt: "asc" },
      take: 10
    });

    for (const item of pendingMessages) {
      await processQueueItem(item);
    }
  } catch (error) {
    console.error("Erro no worker de fila:", error);
  } finally {
    running = false;
  }
}

console.log(`Worker de envios iniciado. Intervalo: ${intervalMs}ms`);
void tick();
setInterval(() => void tick(), intervalMs);

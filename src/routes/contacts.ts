import { parse } from "csv-parse/sync";
import { Router } from "express";
import multer from "multer";
import { prisma } from "../lib/prisma.js";
import { asyncHandler } from "./asyncHandler.js";

type ContactCsvRow = {
  nome?: string;
  telefone?: string;
  name?: string;
  phone?: string;
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024 }
});

export const contactsRouter = Router();

contactsRouter.get("/", asyncHandler(async (_req, res) => {
  const contacts = await prisma.contact.findMany({ orderBy: { createdAt: "desc" } });
  res.json(contacts);
}));

contactsRouter.post("/import", upload.single("file"), asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "Arquivo CSV nao enviado" });
  }

  let rows: ContactCsvRow[];

  try {
    rows = parse(req.file.buffer, {
      bom: true,
      columns: true,
      skip_empty_lines: true,
      trim: true
    }) as ContactCsvRow[];
  } catch {
    return res.status(400).json({ error: "CSV invalido" });
  }

  let imported = 0;

  for (const row of rows) {
    const name = (row.nome ?? row.name)?.trim();
    const phone = (row.telefone ?? row.phone)?.trim();

    if (!name || !phone) {
      continue;
    }

    await prisma.contact.upsert({
      where: { phone },
      update: { name },
      create: { name, phone }
    });

    imported += 1;
  }

  res.status(201).json({ imported });
}));

import "dotenv/config";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { prisma } from "../lib/prisma.js";

const migrationPath = resolve("prisma/migrations/20260521120000_init/migration.sql");

function splitSql(sql: string): string[] {
  const withoutComments = sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");

  return withoutComments
    .split(";")
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
}

function makeIdempotent(statement: string): string {
  return statement
    .replace(/^CREATE TABLE /i, "CREATE TABLE IF NOT EXISTS ")
    .replace(/^CREATE UNIQUE INDEX /i, "CREATE UNIQUE INDEX IF NOT EXISTS ")
    .replace(/^CREATE INDEX /i, "CREATE INDEX IF NOT EXISTS ");
}

async function main(): Promise<void> {
  const sql = await readFile(migrationPath, "utf8");

  for (const statement of splitSql(sql)) {
    await prisma.$executeRawUnsafe(makeIdempotent(statement));
  }

  console.log("Banco SQLite configurado com sucesso.");
}

main()
  .catch((error) => {
    console.error("Erro ao configurar banco:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

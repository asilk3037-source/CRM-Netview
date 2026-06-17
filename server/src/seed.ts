import bcrypt from "bcryptjs";
import { prisma } from "./db";

async function main() {
  const users = [
    { name: "Chefe", email: "chefe@empresa.com", password: "troque-esta-senha", role: "ADMIN" as const },
    { name: "Atendente 1", email: "atendente1@empresa.com", password: "troque-esta-senha", role: "AGENT" as const },
    { name: "Atendente 2", email: "atendente2@empresa.com", password: "troque-esta-senha", role: "AGENT" as const },
  ];

  for (const u of users) {
    const passwordHash = await bcrypt.hash(u.password, 10);
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { name: u.name, email: u.email, passwordHash, role: u.role },
    });
  }

  console.log("Usuários iniciais criados. Troque as senhas no primeiro login.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

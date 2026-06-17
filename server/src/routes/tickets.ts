import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { requireAuth } from "../auth";
import { emit } from "../sockets";
import { archiveChatByContactId, sendTextMessage } from "../whatsapp/connector";

export const ticketsRouter = Router();
ticketsRouter.use(requireAuth);

const ticketInclude = {
  contact: true,
  assignedUser: { select: { id: true, name: true } },
  messages: { orderBy: { sentAt: "asc" as const } },
};

// ADMIN (chefe) sees every ticket; AGENT only sees their own.
ticketsRouter.get("/", async (req, res) => {
  const status = req.query.status as string | undefined;
  const where = {
    ...(status ? { status: status as "OPEN" | "CLOSED" } : {}),
    ...(req.user!.role === "AGENT" ? { assignedUserId: req.user!.id } : {}),
  };
  const tickets = await prisma.ticket.findMany({
    where,
    include: ticketInclude,
    orderBy: { lastMessageAt: "desc" },
  });
  res.json(tickets);
});

ticketsRouter.get("/:id", async (req, res) => {
  const ticket = await prisma.ticket.findUnique({
    where: { id: req.params.id },
    include: ticketInclude,
  });
  if (!ticket) return res.status(404).json({ error: "Chamado não encontrado" });
  if (req.user!.role === "AGENT" && ticket.assignedUserId !== req.user!.id) {
    return res.status(403).json({ error: "Este chamado não é seu" });
  }
  res.json(ticket);
});

const sendMessageSchema = z.object({ body: z.string().min(1) });

ticketsRouter.post("/:id/messages", async (req, res) => {
  const parsed = sendMessageSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Mensagem vazia" });

  const ticket = await prisma.ticket.findUnique({
    where: { id: req.params.id },
    include: { contact: true },
  });
  if (!ticket) return res.status(404).json({ error: "Chamado não encontrado" });
  if (req.user!.role === "AGENT" && ticket.assignedUserId !== req.user!.id) {
    return res.status(403).json({ error: "Este chamado não é seu" });
  }

  try {
    await sendTextMessage(ticket.contact.whatsappJid, parsed.data.body);
  } catch (err) {
    return res.status(503).json({ error: "WhatsApp não está conectado agora. Tente novamente em instantes." });
  }

  const message = await prisma.message.create({
    data: { ticketId: ticket.id, direction: "OUT", body: parsed.data.body },
  });
  await prisma.ticket.update({ where: { id: ticket.id }, data: { lastMessageAt: new Date() } });

  emit("message:new", { ticketId: ticket.id, message });
  res.status(201).json(message);
});

ticketsRouter.post("/:id/close", async (req, res) => {
  const ticket = await prisma.ticket.findUnique({ where: { id: req.params.id } });
  if (!ticket) return res.status(404).json({ error: "Chamado não encontrado" });
  if (req.user!.role === "AGENT" && ticket.assignedUserId !== req.user!.id) {
    return res.status(403).json({ error: "Este chamado não é seu" });
  }
  if (ticket.status === "CLOSED") return res.json(ticket);

  const updated = await prisma.ticket.update({
    where: { id: ticket.id },
    data: { status: "CLOSED", closedAt: new Date() },
  });

  await archiveChatByContactId(ticket.contactId);

  emit("ticket:closed", { id: updated.id });
  res.json(updated);
});

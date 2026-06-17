import { Router } from "express";
import { prisma } from "../db";
import { requireAdmin, requireAuth } from "../auth";

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth, requireAdmin);

dashboardRouter.get("/summary", async (_req, res) => {
  const [openTotal, closedToday, agents] = await Promise.all([
    prisma.ticket.count({ where: { status: "OPEN" } }),
    prisma.ticket.count({
      where: { status: "CLOSED", closedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } },
    }),
    prisma.user.findMany({ where: { role: "AGENT" }, select: { id: true, name: true, isActive: true } }),
  ]);

  const openByAgent = await prisma.ticket.groupBy({
    by: ["assignedUserId"],
    where: { status: "OPEN" },
    _count: { _all: true },
  });
  const closedByAgentToday = await prisma.ticket.groupBy({
    by: ["assignedUserId"],
    where: {
      status: "CLOSED",
      closedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
    },
    _count: { _all: true },
  });

  const openMap = new Map(openByAgent.map((r) => [r.assignedUserId, r._count._all]));
  const closedMap = new Map(closedByAgentToday.map((r) => [r.assignedUserId, r._count._all]));

  const perAgent = agents.map((agent) => ({
    agentId: agent.id,
    name: agent.name,
    isActive: agent.isActive,
    openTickets: openMap.get(agent.id) ?? 0,
    closedToday: closedMap.get(agent.id) ?? 0,
  }));

  res.json({ openTotal, closedToday, perAgent });
});

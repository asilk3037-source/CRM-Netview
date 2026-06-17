import { prisma } from "./db";

/**
 * Picks the agent with the fewest currently-open tickets, so the queue stays
 * balanced even if one agent is away or closes tickets faster than the other.
 * Ties are broken by who was assigned longest ago, so it still alternates
 * like a round robin when both agents are even.
 */
export async function pickNextAgent(): Promise<string | null> {
  const agents = await prisma.user.findMany({
    where: { role: "AGENT", isActive: true },
    select: { id: true },
  });
  if (agents.length === 0) return null;

  const openCounts = await prisma.ticket.groupBy({
    by: ["assignedUserId"],
    where: { status: "OPEN", assignedUserId: { not: null } },
    _count: { _all: true },
  });
  const countByAgent = new Map(agents.map((a) => [a.id, 0]));
  for (const row of openCounts) {
    if (row.assignedUserId) countByAgent.set(row.assignedUserId, row._count._all);
  }

  const lastAssignedRows = await prisma.ticket.findMany({
    where: { assignedUserId: { not: null } },
    orderBy: { openedAt: "desc" },
    select: { assignedUserId: true, openedAt: true },
    take: 50,
  });
  const lastAssignedAt = new Map<string, Date>();
  for (const row of lastAssignedRows) {
    if (row.assignedUserId && !lastAssignedAt.has(row.assignedUserId)) {
      lastAssignedAt.set(row.assignedUserId, row.openedAt);
    }
  }

  let best = agents[0].id;
  let bestCount = countByAgent.get(best) ?? 0;
  let bestLastAssigned = lastAssignedAt.get(best)?.getTime() ?? 0;

  for (const agent of agents.slice(1)) {
    const count = countByAgent.get(agent.id) ?? 0;
    const last = lastAssignedAt.get(agent.id)?.getTime() ?? 0;
    if (count < bestCount || (count === bestCount && last < bestLastAssigned)) {
      best = agent.id;
      bestCount = count;
      bestLastAssigned = last;
    }
  }

  return best;
}

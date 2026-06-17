import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { getSocket } from "../lib/socket";
import { useAuth } from "../context/AuthContext";

interface AgentSummary {
  agentId: string;
  name: string;
  isActive: boolean;
  openTickets: number;
  closedToday: number;
}

interface Summary {
  openTotal: number;
  closedToday: number;
  perAgent: AgentSummary[];
}

export function Dashboard() {
  const { user, logout } = useAuth();
  const [summary, setSummary] = useState<Summary | null>(null);

  async function load() {
    const data = await api.get<Summary>("/dashboard/summary");
    setSummary(data);
  }

  useEffect(() => {
    load();
    const socket = getSocket();
    const refresh = () => load();
    socket.on("ticket:new", refresh);
    socket.on("ticket:closed", refresh);
    return () => {
      socket.off("ticket:new", refresh);
      socket.off("ticket:closed", refresh);
    };
  }, []);

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <h1>Painel — visão geral</h1>
        <div>
          <strong>{user?.name}</strong>
          <button className="link" onClick={logout}>Sair</button>
        </div>
      </header>

      {!summary && <p className="muted">Carregando...</p>}

      {summary && (
        <>
          <div className="cards">
            <div className="stat-card">
              <span className="stat-value">{summary.openTotal}</span>
              <span className="stat-label">Chamados abertos</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{summary.closedToday}</span>
              <span className="stat-label">Encerrados hoje</span>
            </div>
          </div>

          <h2>Distribuição por atendente</h2>
          <table className="agent-table">
            <thead>
              <tr>
                <th>Atendente</th>
                <th>Status</th>
                <th>Abertos agora</th>
                <th>Encerrados hoje</th>
              </tr>
            </thead>
            <tbody>
              {summary.perAgent.map((a) => (
                <tr key={a.agentId}>
                  <td>{a.name}</td>
                  <td>{a.isActive ? "Ativo" : "Inativo"}</td>
                  <td>{a.openTickets}</td>
                  <td>{a.closedToday}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

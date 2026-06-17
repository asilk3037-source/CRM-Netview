import { FormEvent, useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import { getSocket } from "../lib/socket";
import { Ticket, MessageItem } from "../types";
import { useAuth } from "../context/AuthContext";

export function Inbox() {
  const { user, logout } = useAuth();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  async function loadTickets() {
    const data = await api.get<Ticket[]>("/tickets?status=OPEN");
    setTickets(data);
  }

  useEffect(() => {
    loadTickets();
    const socket = getSocket();

    const onNewTicket = () => loadTickets();
    const onClosedTicket = (payload: { id: string }) => {
      setTickets((prev) => prev.filter((t) => t.id !== payload.id));
      setSelectedId((current) => (current === payload.id ? null : current));
    };
    const onNewMessage = (payload: { ticketId: string; message: MessageItem }) => {
      setTickets((prev) => {
        const exists = prev.some((t) => t.id === payload.ticketId);
        if (!exists) {
          loadTickets();
          return prev;
        }
        return prev.map((t) =>
          t.id === payload.ticketId
            ? { ...t, messages: [...t.messages, payload.message], lastMessageAt: payload.message.sentAt }
            : t
        );
      });
    };

    socket.on("ticket:new", onNewTicket);
    socket.on("ticket:closed", onClosedTicket);
    socket.on("message:new", onNewMessage);
    return () => {
      socket.off("ticket:new", onNewTicket);
      socket.off("ticket:closed", onClosedTicket);
      socket.off("message:new", onNewMessage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = useMemo(() => tickets.find((t) => t.id === selectedId) ?? null, [tickets, selectedId]);

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!selected || !draft.trim()) return;
    setSending(true);
    try {
      await api.post(`/tickets/${selected.id}/messages`, { body: draft.trim() });
      setDraft("");
    } finally {
      setSending(false);
    }
  }

  async function handleClose() {
    if (!selected) return;
    if (!confirm("Encerrar este chamado? A conversa será arquivada no WhatsApp.")) return;
    await api.post(`/tickets/${selected.id}/close`);
    setTickets((prev) => prev.filter((t) => t.id !== selected.id));
    setSelectedId(null);
  }

  return (
    <div className="inbox-layout">
      <aside className="ticket-list">
        <div className="ticket-list-header">
          <strong>{user?.name}</strong>
          <button className="link" onClick={logout}>Sair</button>
        </div>
        {tickets.length === 0 && <p className="muted">Nenhum chamado aberto.</p>}
        {tickets.map((t) => (
          <button
            key={t.id}
            className={`ticket-item ${t.id === selectedId ? "active" : ""}`}
            onClick={() => setSelectedId(t.id)}
          >
            <span className="ticket-name">{t.contact.name || t.contact.phone}</span>
            <span className="ticket-preview">
              {t.messages[t.messages.length - 1]?.body ?? "(sem mensagens)"}
            </span>
          </button>
        ))}
      </aside>

      <main className="chat-panel">
        {!selected && <p className="muted centered">Selecione um chamado na lista</p>}
        {selected && (
          <>
            <header className="chat-header">
              <div>
                <strong>{selected.contact.name || selected.contact.phone}</strong>
                <span className="muted"> · {selected.contact.phone}</span>
              </div>
              <button className="danger" onClick={handleClose}>Encerrar atendimento</button>
            </header>
            <div className="messages">
              {selected.messages.map((m) => (
                <div key={m.id} className={`bubble ${m.direction === "OUT" ? "out" : "in"}`}>
                  {m.body}
                </div>
              ))}
            </div>
            <form className="composer" onSubmit={handleSend}>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Digite sua resposta..."
              />
              <button type="submit" disabled={sending || !draft.trim()}>Enviar</button>
            </form>
          </>
        )}
      </main>
    </div>
  );
}

export interface Contact {
  id: string;
  phone: string;
  name: string | null;
  whatsappJid: string;
}

export interface MessageItem {
  id: string;
  ticketId: string;
  direction: "IN" | "OUT";
  body: string;
  sentAt: string;
}

export interface Ticket {
  id: string;
  status: "OPEN" | "CLOSED";
  openedAt: string;
  closedAt: string | null;
  lastMessageAt: string;
  contact: Contact;
  assignedUser: { id: string; name: string } | null;
  messages: MessageItem[];
}

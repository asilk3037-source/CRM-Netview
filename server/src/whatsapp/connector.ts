import {
  default as makeWASocket,
  DisconnectReason,
  useMultiFileAuthState,
  WASocket,
  proto,
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import P from "pino";
import QRCode from "qrcode";
import { prisma } from "../db";
import { env } from "../env";
import { pickNextAgent } from "../queue";
import { emit } from "../sockets";

type ConnectionState = "starting" | "qr" | "connected" | "disconnected";

let sock: WASocket | null = null;
let currentState: ConnectionState = "starting";
let currentQrDataUrl: string | null = null;

export function getWhatsappStatus() {
  return { state: currentState, qr: currentQrDataUrl };
}

function extractText(message: proto.IWebMessageInfo): string {
  const m = message.message;
  if (!m) return "";
  if (m.conversation) return m.conversation;
  if (m.extendedTextMessage?.text) return m.extendedTextMessage.text;
  if (m.imageMessage) return m.imageMessage.caption || "[imagem]";
  if (m.videoMessage) return m.videoMessage.caption || "[vídeo]";
  if (m.audioMessage) return "[áudio]";
  if (m.documentMessage) return "[documento]";
  if (m.stickerMessage) return "[sticker]";
  return "";
}

async function rememberLastMessage(contactId: string, msg: proto.IWebMessageInfo) {
  await prisma.contact.update({
    where: { id: contactId },
    data: {
      lastMsgId: msg.key.id ?? undefined,
      lastMsgFromMe: msg.key.fromMe ?? false,
      lastMsgTimestamp: Number(msg.messageTimestamp ?? Math.floor(Date.now() / 1000)),
    },
  });
}

async function findOrCreateContact(jid: string, pushName?: string | null) {
  const phone = jid.split("@")[0];
  const existing = await prisma.contact.findUnique({ where: { whatsappJid: jid } });
  if (existing) {
    if (pushName && pushName !== existing.name) {
      return prisma.contact.update({ where: { id: existing.id }, data: { name: pushName } });
    }
    return existing;
  }
  return prisma.contact.create({
    data: { phone, whatsappJid: jid, name: pushName ?? phone },
  });
}

async function handleIncomingMessage(msg: proto.IWebMessageInfo) {
  const jid = msg.key.remoteJid;
  if (!jid || jid === "status@broadcast") return;
  if (msg.key.fromMe) return; // outgoing messages are handled by sendTextMessage()

  const contact = await findOrCreateContact(jid, msg.pushName);
  await rememberLastMessage(contact.id, msg);

  const body = extractText(msg) || "[mensagem sem texto suportado]";

  let ticket = await prisma.ticket.findFirst({
    where: { contactId: contact.id, status: "OPEN" },
  });

  if (!ticket) {
    const assignedUserId = await pickNextAgent();
    ticket = await prisma.ticket.create({
      data: { contactId: contact.id, assignedUserId, lastMessageAt: new Date() },
    });
    await unarchiveChat(jid);
    emit("ticket:new", await serializeTicket(ticket.id));
  } else {
    await prisma.ticket.update({
      where: { id: ticket.id },
      data: { lastMessageAt: new Date() },
    });
  }

  const message = await prisma.message.create({
    data: {
      ticketId: ticket.id,
      direction: "IN",
      body,
      whatsappMsgId: msg.key.id ?? undefined,
    },
  });

  emit("message:new", { ticketId: ticket.id, message });
}

async function serializeTicket(ticketId: string) {
  return prisma.ticket.findUnique({
    where: { id: ticketId },
    include: { contact: true, assignedUser: { select: { id: true, name: true } } },
  });
}

async function archiveChat(jid: string, archive: boolean) {
  if (!sock) return;
  const contact = await prisma.contact.findUnique({ where: { whatsappJid: jid } });
  if (!contact?.lastMsgId) return;
  try {
    await sock.chatModify(
      {
        archive,
        lastMessages: [
          {
            key: {
              remoteJid: jid,
              fromMe: contact.lastMsgFromMe ?? false,
              id: contact.lastMsgId,
            },
            messageTimestamp: contact.lastMsgTimestamp ?? Math.floor(Date.now() / 1000),
          },
        ],
      },
      jid
    );
  } catch (err) {
    P().warn({ err }, "Falha ao (des)arquivar conversa no WhatsApp");
  }
}

export async function archiveChatByContactId(contactId: string) {
  const contact = await prisma.contact.findUnique({ where: { id: contactId } });
  if (contact) await archiveChat(contact.whatsappJid, true);
}

async function unarchiveChat(jid: string) {
  await archiveChat(jid, false);
}

export async function sendTextMessage(jid: string, text: string) {
  if (!sock) throw new Error("WhatsApp não está conectado");
  const sent = await sock.sendMessage(jid, { text });
  if (sent) await rememberLastMessageFromSent(jid, sent);
  return sent;
}

async function rememberLastMessageFromSent(jid: string, msg: proto.IWebMessageInfo) {
  const contact = await prisma.contact.findUnique({ where: { whatsappJid: jid } });
  if (contact) await rememberLastMessage(contact.id, msg);
}

export async function startWhatsapp() {
  const { state, saveCreds } = await useMultiFileAuthState(env.authDir);

  sock = makeWASocket({
    auth: state,
    logger: P({ level: "silent" }) as any,
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", async (update) => {
    const { connection, qr, lastDisconnect } = update;

    if (qr) {
      currentState = "qr";
      currentQrDataUrl = await QRCode.toDataURL(qr);
      emit("whatsapp:status", getWhatsappStatus());
    }

    if (connection === "open") {
      currentState = "connected";
      currentQrDataUrl = null;
      emit("whatsapp:status", getWhatsappStatus());
    }

    if (connection === "close") {
      currentState = "disconnected";
      emit("whatsapp:status", getWhatsappStatus());
      const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode;
      if (statusCode !== DisconnectReason.loggedOut) {
        startWhatsapp();
      }
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      try {
        await handleIncomingMessage(msg);
      } catch (err) {
        P().error({ err }, "Erro processando mensagem recebida");
      }
    }
  });

  return sock;
}

export function getSocket() {
  return sock;
}

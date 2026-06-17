import express from "express";
import "express-async-errors";
import cors from "cors";
import http from "http";
import { Server as IOServer } from "socket.io";
import { env } from "./env";
import { setIO } from "./sockets";
import { authRouter } from "./routes/auth";
import { ticketsRouter } from "./routes/tickets";
import { usersRouter } from "./routes/users";
import { dashboardRouter } from "./routes/dashboard";
import { whatsappRouter } from "./routes/whatsapp";
import { startWhatsapp } from "./whatsapp/connector";

const app = express();
app.use(cors({ origin: env.webOrigin }));
app.use(express.json());

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRouter);
app.use("/api/tickets", ticketsRouter);
app.use("/api/users", usersRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/whatsapp", whatsappRouter);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("Erro não tratado:", err);
  res.status(500).json({ error: "Erro interno do servidor" });
});

const server = http.createServer(app);
const io = new IOServer(server, { cors: { origin: env.webOrigin } });
setIO(io);

server.listen(env.port, () => {
  console.log(`CRM Netview API rodando na porta ${env.port}`);
});

startWhatsapp().catch((err) => {
  console.error("Falha ao iniciar conexão com WhatsApp", err);
});

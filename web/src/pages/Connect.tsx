import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { getSocket } from "../lib/socket";

interface WhatsappStatus {
  state: "starting" | "qr" | "connected" | "disconnected";
  qr: string | null;
}

export function Connect() {
  const [status, setStatus] = useState<WhatsappStatus | null>(null);

  useEffect(() => {
    api.get<WhatsappStatus>("/whatsapp/status").then(setStatus);
    const socket = getSocket();
    socket.on("whatsapp:status", setStatus);
    return () => {
      socket.off("whatsapp:status", setStatus);
    };
  }, []);

  return (
    <div className="centered-page">
      <div className="card">
        <h1>Conectar WhatsApp</h1>
        {!status && <p className="muted">Carregando status...</p>}
        {status?.state === "connected" && (
          <p className="success">WhatsApp conectado! Pode fechar esta página.</p>
        )}
        {status?.state === "qr" && status.qr && (
          <>
            <p className="muted">
              Abra o WhatsApp no celular do número do suporte → Mais opções → Aparelhos
              conectados → Conectar um aparelho, e escaneie o QR Code abaixo.
            </p>
            <img src={status.qr} alt="QR Code do WhatsApp" className="qr" />
          </>
        )}
        {status?.state === "starting" && <p className="muted">Iniciando conexão...</p>}
        {status?.state === "disconnected" && (
          <p className="error">Desconectado. Aguarde, o sistema tentará reconectar.</p>
        )}
      </div>
    </div>
  );
}

import { Router } from "express";
import { requireAuth } from "../auth";
import { getWhatsappStatus } from "../whatsapp/connector";

export const whatsappRouter = Router();
whatsappRouter.use(requireAuth);

whatsappRouter.get("/status", (_req, res) => {
  res.json(getWhatsappStatus());
});

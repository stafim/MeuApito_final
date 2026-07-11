import { MercadoPagoConfig, Preference, Payment } from "mercadopago";
import type { IStorage } from "./storage";

const MP_SETTINGS_KEYS = ["mpAccessToken", "mpPublicKey"];

export async function getMPClient(storage: IStorage): Promise<MercadoPagoConfig> {
  const settings = await storage.getSettings(MP_SETTINGS_KEYS);
  if (!settings.mpAccessToken) {
    throw new Error("Access Token do Mercado Pago não configurado");
  }
  return new MercadoPagoConfig({ accessToken: settings.mpAccessToken });
}

export async function getMPPublicKey(storage: IStorage): Promise<string> {
  const settings = await storage.getSettings(MP_SETTINGS_KEYS);
  if (!settings.mpPublicKey) {
    throw new Error("Chave pública do Mercado Pago não configurada");
  }
  return settings.mpPublicKey;
}

export async function getActiveGateway(storage: IStorage): Promise<"stripe" | "mercadopago"> {
  const settings = await storage.getSettings(["paymentGateway"]);
  const gw = settings.paymentGateway;
  if (gw === "mercadopago") return "mercadopago";
  return "stripe";
}

// In-memory store for MP preference metadata (cleared after verification)
export const mpPreferenceStore = new Map<string, Record<string, string>>();

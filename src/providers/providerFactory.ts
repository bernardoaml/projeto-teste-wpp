import { MockWhatsAppProvider } from "./MockWhatsAppProvider.js";
import type { WhatsAppProvider } from "./WhatsAppProvider.js";

export function createWhatsAppProvider(): WhatsAppProvider {
  const provider = process.env.WHATSAPP_PROVIDER ?? "mock";

  if (provider !== "mock") {
    console.warn(`Provider "${provider}" ainda nao configurado. Usando mock.`);
  }

  return new MockWhatsAppProvider();
}

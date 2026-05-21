import type { WhatsAppProvider } from "./WhatsAppProvider.js";

export class MockWhatsAppProvider implements WhatsAppProvider {
  async sendMessage(phone: string, message: string): Promise<void> {
    console.log(`[MOCK] Enviando mensagem para ${phone}: ${message}`);
  }
}

import { Resend } from "resend";
import { ENV } from "../../../config";
import { EmailInterface } from "../../email/types";

export interface ISendEventPayload {
  event: "Account Created" | "Program Purchased";
  email: string;
  payload?: Record<string, unknown>;
}

export class ResendService {
  private readonly client: Resend;

  constructor() {
    this.client = new Resend(ENV.RESEND_API_KEY);
  }

  async sendEvent({ event, email, payload }: ISendEventPayload): Promise<void> {
    try {
      const { error } = await this.client.events.send({
        event,
        email,
        payload,
      });

      if (error) {
        console.error("Failed to send Resend event:", error);
      }
    } catch (error) {
      console.error("Failed to send Resend event:", error);
    }
  }
}

export default new ResendService();

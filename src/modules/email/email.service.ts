import { EmailInterface } from "./types";
import { ENV } from "../../config";
import { Resend } from "resend";
import mjml2html from "mjml";
import { emailQueue } from "./email.queue";
import fs from "fs";
const resend = new Resend(ENV.RESEND_API_KEY);

class EmailService {
  private from = {
    name: "Safari Funded",
    email: ENV.RESEND_FROM_EMAIL,
  };

  public sendEmail = async ({
    to,
    subject,
    html,
    attachments,
  }: EmailInterface) => {
    try {
      const emailOutput = await mjml2html(html, {});
      const { data, error } = await resend.emails.send({
        from: `${this.from.name} <${this.from.email}>`,
        to: Array.isArray(to) ? to : [to],
        subject,
        html: emailOutput.html,
        attachments: attachments
          ? await Promise.all(
              attachments.map(async (attachment) => ({
                filename: attachment.filename,
                content: await fs.promises.readFile(attachment.path),
              })),
            )
          : undefined,
      });

      if (error) {
        console.error("Resend error:", error);
        return false;
      }

      return !!data;
    } catch (error) {
      console.error("Error sending email:", error);
      return false;
    }
  };

  public useEmailQueue = async (emailData: EmailInterface) => {
    await emailQueue.add("sendEmail", emailData);
  };
}

export default new EmailService();

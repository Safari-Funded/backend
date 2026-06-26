import { EmailInterface } from "./types";
import { ENV } from "../../config";
import { Resend } from "resend";
import mjml2html from "mjml";
import { emailQueue } from "./email.queue";

const resend = new Resend(ENV.RESEND_API_KEY);

class EmailService {
  private from = {
    name: "Safari Funded",
    email: ENV.RESEND_FROM_EMAIL,
  };

  public sendEmail = async ({ to, subject, html }: EmailInterface) => {
    try {
      const emailOutput = await mjml2html(html, {});
      const { data, error } = await resend.emails.send({
        from: `${this.from.name} <${this.from.email}>`,
        to: Array.isArray(to) ? to : [to],
        subject,
        html: emailOutput.html,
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
    console.log({ email: emailData.to }, "Email queued successfully");
  };
}

export default new EmailService();

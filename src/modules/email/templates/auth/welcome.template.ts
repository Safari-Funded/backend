import { SUPPORT_EMAIL } from "../../constants";
import { EmailParams } from "../../types";
import {
  EMAIL_BRAND,
  EMAIL_FOOTER,
  EMAIL_HEAD,
  EMAIL_REGARDS,
} from "../../components";

export const WelcomeTemplate = ({ user }: EmailParams) => {
  return `
<mjml>
  ${EMAIL_HEAD}
  <mj-body background-color="#f3f3f3">
    ${EMAIL_BRAND}

    <mj-section background-color="#ffffff">
      <mj-column>

        <mj-text
          font-size="18px"
          line-height="1.6"
          color="#333333"
          font-family="Poppins, Arial"
          font-weight="500"
          text-transform="capitalize"
        >
          Welcome aboard, ${user.first_name} 👋
        </mj-text>

        <mj-text
          font-size="16px"
          line-height="1.7"
          color="#333333"
          font-family="Poppins, Arial"
          font-weight="300"
        >
          You’ve just joined <strong>Safari Funded</strong> — The Best Prop Trading Firm in Africa.
          We’re excited to have you in the community of traders building discipline, consistency, and funded success.
        </mj-text>

        <mj-text
          font-size="16px"
          line-height="1.7"
          color="#333333"
          font-family="Poppins, Arial"
          font-weight="300"
        >
          Trade Wild. Get Funded. Prove your edge and unlock capital up to <strong>$25,000</strong> while keeping up to <strong>80% of your profits</strong>.
        </mj-text>

        <mj-divider border-color="#eaeaea" />

        <mj-text
          font-size="16px"
          line-height="1.7"
          color="#333333"
          font-family="Poppins, Arial"
          font-weight="400"
        >
          What happens next?
        </mj-text>

        <mj-text
          font-size="15px"
          line-height="1.7"
          color="#555555"
          font-family="Poppins, Arial"
          font-weight="300"
        >
          • Log in to your dashboard and explore your trading environment <br/>
          • Start your evaluation or funded challenge <br/>
          • Follow your risk rules and build consistency <br/>
          • Scale your account as you grow
        </mj-text>

        <mj-text
          font-size="16px"
          line-height="1.7"
          color="#333333"
          font-family="Poppins, Arial"
          font-weight="300"
        >
          If you ever need help, our support team is here for you at
          <a href="mailto:${SUPPORT_EMAIL}" style="color:#005148">
            ${SUPPORT_EMAIL}
          </a>.
        </mj-text>

        ${EMAIL_REGARDS}

      </mj-column>
    </mj-section>

    ${EMAIL_FOOTER}
  </mj-body>
</mjml>
`;
};

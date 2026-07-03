import { SUPPORT_EMAIL } from "../../constants";
import { EmailParams } from "../../types";
import {
  EMAIL_BRAND,
  EMAIL_FOOTER,
  EMAIL_HEAD,
  EMAIL_REGARDS,
} from "../../components";

export const AccountCredentialsTemplate = ({ user, params }: EmailParams) => {
  return `
<mjml>
  ${EMAIL_HEAD}
  <mj-body background-color="#f3f3f3">
    ${EMAIL_BRAND}

    <mj-section background-color="#ffffff">
      <mj-column>

        <mj-text font-size="18px" line-height="1.6" color="#333333" font-family="Poppins, Arial" font-weight="600">
          Welcome to Safari Funded, ${user.first_name}
        </mj-text>

        <mj-text font-size="16px" line-height="1.6" color="#333333" font-family="Poppins, Arial" font-weight="300">
          Your trading platform account has been successfully created. You can now log in and start exploring available challenges and funding programs.
        </mj-text>

        <mj-divider border-color="#eeeeee" />

        <mj-text font-size="16px" font-family="Poppins, Arial" color="#333333" font-weight="500">
          Account Details
        </mj-text>

        <mj-text font-size="15px" font-family="Poppins, Arial" color="#333333" line-height="1.8">
          <strong>Email:</strong> ${user.email}<br/>
          <strong>Password:</strong> ${params.password}
        </mj-text>

        <mj-text font-size="15px" font-family="Poppins, Arial" color="#333333" line-height="1.8">
          You can access your trading dashboard using the link below:
        </mj-text>

        <mj-button
          background-color="#6C3BFF"
          color="#ffffff"
          font-family="Poppins, Arial"
          font-size="16px"
          href="https://prop.safarifunded.com/"
        >
          Go to Trading Platform
        </mj-button>

        <mj-text font-size="14px" line-height="1.6" color="#777777" font-family="Poppins, Arial">
          Please keep your credentials safe and do not share them with anyone.
        </mj-text>

        <mj-text font-size="14px" line-height="1.6" color="#777777" font-family="Poppins, Arial">
          If you did not request this account or need assistance, contact us at
          <a href="mailto:${SUPPORT_EMAIL}" style="color:#6C3BFF">${SUPPORT_EMAIL}</a>.
        </mj-text>

        ${EMAIL_REGARDS}

      </mj-column>
    </mj-section>

    ${EMAIL_FOOTER}
  </mj-body>
</mjml>
`;
};

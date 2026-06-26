import { SUPPORT_EMAIL } from "../../constants";
import { EmailParams } from "../../types";
import { EMAIL_BRAND, EMAIL_FOOTER, EMAIL_HEAD } from "../../components";
import { EMAIL_REGARDS } from "../../components";

export const ForgotPasswordTemplate = ({ user, params }: EmailParams) => {
  return `
<mjml>
  ${EMAIL_HEAD}
  <mj-body background-color="#f3f3f3">
    ${EMAIL_BRAND}
    <mj-section background-color="#ffffff" >
      <mj-column>
        <mj-text font-size="16px" line-height="1.6" color="#333333" font-family="Poppins, Arial" font-weight="300" text-transform="capitalize">
          Hello ${user.first_name},
        </mj-text>

        <mj-text font-size="16px" line-height="1.6" color="#333333" font-family="Poppins, Arial" font-weight="300">
          We received a request to reset your password. Please use the 6-digit code below to reset your password securely.
        </mj-text>
        <mj-text font-size="26px" line-height="1.6" color="#333333" font-family="Poppins, Arial" font-weight="700" align="center">
          <span style="display:inline-block; padding:8px; background:#EEE7F7;"> ${params.code} </span>
        </mj-text>
        <mj-text font-size="16px" line-height="1.6" color="#333333" font-family="Poppins, Arial" font-weight="300">
          This code is valid for 15 minutes. If you did not request a password reset, please ignore this email or contact support.
        </mj-text>

        <mj-text font-size="16px" line-height="1.6" color="#333333" font-family="Poppins, Arial" font-weight="300">
          If you need further assistance, please reach out to our support team at <a href="mailto:${SUPPORT_EMAIL}" style="color:#005148">${SUPPORT_EMAIL}</a>.
        </mj-text>
        ${EMAIL_REGARDS}
      </mj-column>
    </mj-section>
    ${EMAIL_FOOTER}
  </mj-body>
</mjml>
`;
};

import { SUPPORT_EMAIL } from "../../constants";
import { EmailParams } from "../../types";
import {
  EMAIL_BRAND,
  EMAIL_FOOTER,
  EMAIL_HEAD,
  EMAIL_REGARDS,
} from "../../components";

export const PasswordResetSuccessTemplate = ({ user }: EmailParams) => {
  return `
<mjml>
  ${EMAIL_HEAD}
  <mj-body background-color="#f3f3f3">
    ${EMAIL_BRAND}

    <mj-section background-color="#ffffff" >
      <mj-column>

        <mj-text
          font-size="16px"
          line-height="1.6"
          color="#333333"
          font-family="Poppins, Arial"
          font-weight="300"
          text-transform="capitalize"
        >
          Hello ${user.first_name},
        </mj-text>

        <mj-text
          font-size="16px"
          line-height="1.6"
          color="#333333"
          font-family="Poppins, Arial"
          font-weight="300"
        >
          Your password has been successfully reset. You can now log in to your account using your new credentials.
        </mj-text>

        <mj-text
          font-size="16px"
          line-height="1.6"
          color="#333333"
          font-family="Poppins, Arial"
          font-weight="300"
        >
          If you did not perform this action, please secure your account immediately by contacting our support team.
        </mj-text>

        <mj-text
          font-size="16px"
          line-height="1.6"
          color="#333333"
          font-family="Poppins, Arial"
          font-weight="300"
        >
          For assistance, reach out to us at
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

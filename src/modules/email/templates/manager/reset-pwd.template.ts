import { SUPPORT_EMAIL } from "../../constants";
import { EmailParams } from "../../types";
import {
  EMAIL_BRAND,
  EMAIL_FOOTER,
  EMAIL_HEAD,
  EMAIL_REGARDS,
} from "../../components";

export const ManagerPasswordResetTemplate = ({ user, params }: EmailParams) => {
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
          font-weight="600"
        >
          Your Safari Funded Admin Password Has Been Reset
        </mj-text>

        <mj-text 
          font-size="16px" 
          line-height="1.6" 
          color="#333333" 
          font-family="Poppins, Arial"
          font-weight="300"
        >
          Hello ${user.first_name}, your Safari Funded admin account password
          has been reset by an administrator.
        </mj-text>

        <mj-divider border-color="#eeeeee" />

        <mj-text
          font-size="16px"
          font-family="Poppins, Arial"
          color="#333333"
          font-weight="500"
        >
          Your New Login Credentials
        </mj-text>

        <mj-text
          font-size="15px"
          font-family="Poppins, Arial"
          color="#333333"
          line-height="1.8"
        >
          <strong>Email:</strong> ${user.email}<br/>
          <strong>Temporary Password:</strong> ${params.password}
        </mj-text>

        <mj-text
          font-size="15px"
          font-family="Poppins, Arial"
          color="#333333"
          line-height="1.8"
        >
          Please log in with the temporary password above and change your
          password immediately to keep your account secure.
        </mj-text>

        <mj-button
          background-color="#005148"
          color="#ffffff"
          font-family="Poppins, Arial"
          font-size="16px"
          href="https://admin.safarifunded.com/"
        >
          Login To Admin Dashboard
        </mj-button>

        <mj-text
          font-size="14px"
          line-height="1.6"
          color="#777777"
          font-family="Poppins, Arial"
        >
          For your security, do not share your password with anyone.
          Safari Funded staff will never request your password.
        </mj-text>

        <mj-text
          font-size="14px"
          line-height="1.6"
          color="#777777"
          font-family="Poppins, Arial"
        >
          If you did not request this password reset or believe this was done
          without your authorization, contact us immediately at
          <a 
            href="mailto:${SUPPORT_EMAIL}" 
            style="color:#005148"
          >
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

import { SUPPORT_EMAIL } from "../../constants";
import { EmailParams } from "../../types";
import {
  EMAIL_BRAND,
  EMAIL_FOOTER,
  EMAIL_HEAD,
  EMAIL_REGARDS,
} from "../../components";

export const ManagerInviteTemplate = ({ user, params }: EmailParams) => {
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
          Welcome to Safari Funded Admin, ${user.first_name}
        </mj-text>

        <mj-text 
          font-size="16px" 
          line-height="1.6" 
          color="#333333" 
          font-family="Poppins, Arial" 
          font-weight="300"
        >
          You have been invited to join the Safari Funded administration portal. 
          Your account has been created and you can now access the admin dashboard.
        </mj-text>

        <mj-divider border-color="#eeeeee" />

        <mj-text 
          font-size="16px" 
          font-family="Poppins, Arial" 
          color="#333333" 
          font-weight="500"
        >
          Login Details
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
          Use the credentials above to sign in to the administration portal.
          For security reasons, please change your password immediately after your first login.
        </mj-text>

        <mj-button
          background-color="#005148"
          color="#ffffff"
          font-family="Poppins, Arial"
          font-size="16px"
          href="https://admin.safarifunded.com/"
        >
          Open Admin Portal
        </mj-button>

        <mj-text 
          font-size="14px" 
          line-height="1.6" 
          color="#777777" 
          font-family="Poppins, Arial"
        >
          Your access level and available features are determined by the role assigned to your account.
          Do not share your login credentials with anyone.
        </mj-text>

        <mj-text 
          font-size="14px" 
          line-height="1.6" 
          color="#777777" 
          font-family="Poppins, Arial"
        >
          If you were not expecting this invitation or need assistance, contact us at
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

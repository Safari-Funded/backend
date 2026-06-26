import { SUPPORT_EMAIL } from "../../constants";
import { EmailParams } from "../../types";
import { EMAIL_BRAND, EMAIL_FOOTER, EMAIL_HEAD } from "../../components";
import { EMAIL_REGARDS } from "../../components";
export const OtpTemplate = ({ user, params }: EmailParams) => {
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
          Please enter the 6-digit code in the designated field on our platform to complete the verification process. This step is crucial to protect your account and ensure that only you can access it.
        </mj-text>
        <mj-text font-size="26px" line-height="1.6" color="#333333" font-family="Poppins, Arial" font-weight="700" align="center">
          <span style="display:inline-block; padding:8px; background:#EEE7F7;"> ${params.code} </span>
        </mj-text>
        <mj-text font-size="16px" line-height="1.6" color="#333333" font-family="Poppins, Arial" font-weight="300">
          This verification code is only valid for 15 minutes and you would need to request another one once expired.
        </mj-text>

        <mj-text font-size="16px" line-height="1.6" color="#333333" font-family="Poppins, Arial" font-weight="300">
          If you have any questions or require further assistance, please do not hesitate to contact our support team at <a href="mailto:${SUPPORT_EMAIL}" style="color:#0c4d5e">${SUPPORT_EMAIL}</a>. We are here to help you.
        </mj-text>
        ${EMAIL_REGARDS}
      </mj-column>
    </mj-section>
    ${EMAIL_FOOTER}
  </mj-body>
</mjml>
`;
};

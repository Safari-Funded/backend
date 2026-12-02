import { SUPPORT_EMAIL } from "../../constants";
import { EmailParams } from "../../types";
import {
  EMAIL_BRAND,
  EMAIL_FOOTER,
  EMAIL_HEAD,
  EMAIL_REGARDS,
} from "../../components";

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export interface TradingCredentialsParams {
  login: number;
  password: string;
  investor_password?: string | null;
  server: string;
  account_size: string;
  challenge_name: string;
  platform_url: string;
}

export const TradingCredentialsTemplate = ({ user, params }: EmailParams) => {
  const p = params as TradingCredentialsParams;
  return `
<mjml>
  ${EMAIL_HEAD}
  <mj-body background-color="#f3f3f3">
    ${EMAIL_BRAND}
    <mj-section background-color="#ffffff">
      <mj-column>
        <mj-text font-size="18px" line-height="1.6" color="#333333" font-family="Poppins, Arial" font-weight="600">
          Your ${esc(p.account_size)} ${esc(p.challenge_name)} account is ready, ${esc(user.first_name)}
        </mj-text>
        <mj-text font-size="16px" line-height="1.6" color="#333333" font-family="Poppins, Arial" font-weight="300">
          Thank you for your purchase. Use the details below to log in to MetaTrader 5.
        </mj-text>
        <mj-divider border-color="#eeeeee" />
        <mj-text font-size="15px" font-family="Poppins, Arial" color="#333333" line-height="1.9">
          <strong>Platform:</strong> MetaTrader 5<br/>
          <strong>Server:</strong> ${esc(p.server)}<br/>
          <strong>Login:</strong> ${esc(p.login)}<br/>
          <strong>Password:</strong> ${esc(p.password)}<br/>
          ${p.investor_password ? `<strong>Investor (read-only) password:</strong> ${esc(p.investor_password)}<br/>` : ""}
          <strong>Account size:</strong> ${esc(p.account_size)}
        </mj-text>
        <mj-button background-color="#005148" color="#ffffff" font-family="Poppins, Arial" font-size="16px" href="${esc(p.platform_url)}">
          Open your dashboard
        </mj-button>
        <mj-text font-size="14px" line-height="1.6" color="#777777" font-family="Poppins, Arial">
          Keep these credentials private. We will email you if your account approaches its drawdown limits.
          Need help? <a href="mailto:${SUPPORT_EMAIL}" style="color:#005148">${SUPPORT_EMAIL}</a>.
        </mj-text>
        ${EMAIL_REGARDS}
      </mj-column>
    </mj-section>
    ${EMAIL_FOOTER}
  </mj-body>
</mjml>
`;
};

import { SUPPORT_EMAIL } from "../../constants";
import { EmailParams } from "../../types";
import {
  EMAIL_BRAND,
  EMAIL_FOOTER,
  EMAIL_HEAD,
  EMAIL_REGARDS,
} from "../../components";

export interface DrawdownAlertParams {
  login: number;
  kind: "daily" | "max";
  level: number | "breach";
  drawdown_pct: number;
  limit_pct: number;
  used_pct: number;
  equity: number;
  platform_url: string;
}

export const DrawdownAlertTemplate = ({ user, params }: EmailParams) => {
  const p = params as DrawdownAlertParams;
  const label = p.kind === "daily" ? "daily drawdown" : "maximum drawdown";
  const breach = p.level === "breach";
  const headline = breach
    ? `Your account ${p.login} has breached the ${label} limit`
    : `Warning: account ${p.login} has used ${Math.floor(p.used_pct)}% of its ${label} limit`;
  const body = breach
    ? "Trading on this account has been stopped under the challenge rules. Contact support if you believe this is an error."
    : "Consider reducing risk or closing open positions to stay within the rules.";
  return `
<mjml>
  ${EMAIL_HEAD}
  <mj-body background-color="#f3f3f3">
    ${EMAIL_BRAND}
    <mj-section background-color="#ffffff">
      <mj-column>
        <mj-text font-size="18px" line-height="1.6" color="${breach ? "#b00020" : "#333333"}" font-family="Poppins, Arial" font-weight="600">
          ${headline}
        </mj-text>
        <mj-text font-size="15px" font-family="Poppins, Arial" color="#333333" line-height="1.8">
          Hi ${user.first_name},<br/>
          Current ${label}: <strong>${p.drawdown_pct.toFixed(2)}%</strong> of a <strong>${p.limit_pct}%</strong> limit.<br/>
          Current equity: <strong>${p.equity.toFixed(2)}</strong><br/><br/>
          ${body}
        </mj-text>
        <mj-button background-color="#005148" color="#ffffff" font-family="Poppins, Arial" font-size="16px" href="${p.platform_url}">
          View account
        </mj-button>
        <mj-text font-size="14px" color="#777777" font-family="Poppins, Arial">
          Support: <a href="mailto:${SUPPORT_EMAIL}" style="color:#005148">${SUPPORT_EMAIL}</a>
        </mj-text>
        ${EMAIL_REGARDS}
      </mj-column>
    </mj-section>
    ${EMAIL_FOOTER}
  </mj-body>
</mjml>
`;
};

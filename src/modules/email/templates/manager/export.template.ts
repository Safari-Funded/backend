import {
  EMAIL_BRAND,
  EMAIL_FOOTER,
  EMAIL_HEAD,
  EMAIL_REGARDS,
} from "../../components";

interface ExportNotificationTemplateParams {
  params: {
    exportName: string;
    recordCount?: number;
    generatedAt?: string;
  };
}

export const ExportNotificationTemplate = ({
  params,
}: ExportNotificationTemplateParams) => {
  return `
<mjml>
  ${EMAIL_HEAD}

  <mj-body background-color="#f3f3f3">
    ${EMAIL_BRAND}

    <mj-section background-color="#ffffff">
      <mj-column>

        <mj-text
          font-size="18px"
          font-family="Poppins, Arial"
          font-weight="600"
          color="#333333"
        >
          Export Ready
        </mj-text>

        <mj-text
          font-size="16px"
          line-height="1.8"
          font-family="Poppins, Arial"
          color="#333333"
        >
          Your requested export has been generated successfully. The CSV file is attached to this email.
        </mj-text>

        <mj-divider border-color="#eeeeee" />

        <mj-text
          font-size="16px"
          font-family="Poppins, Arial"
          font-weight="600"
          color="#333333"
        >
          Export Details
        </mj-text>

        <mj-table>
          <tr>
            <td style="padding:8px 0;font-weight:600;">Export</td>
            <td style="padding:8px 0;">${params.exportName ?? "Data Export"}</td>
          </tr>

          ${
            params.recordCount !== undefined
              ? `
          <tr>
            <td style="padding:8px 0;font-weight:600;">Records</td>
            <td style="padding:8px 0;">${params.recordCount.toLocaleString()}</td>
          </tr>`
              : ""
          }

          ${
            params.generatedAt
              ? `
          <tr>
            <td style="padding:8px 0;font-weight:600;">Generated</td>
            <td style="padding:8px 0;">${params.generatedAt}</td>
          </tr>`
              : ""
          }
        </mj-table>

        <mj-text
          font-size="14px"
          color="#777777"
          font-family="Poppins, Arial"
        >
          The exported file is attached for your review.
        </mj-text>

        ${EMAIL_REGARDS}

      </mj-column>
    </mj-section>

    ${EMAIL_FOOTER}
  </mj-body>
</mjml>
`;
};

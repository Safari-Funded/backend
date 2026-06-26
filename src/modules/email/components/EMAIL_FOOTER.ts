import { EMAIL_FOOTER_TEXT } from "../constants";

export const EMAIL_FOOTER = `
   <mj-section background-color="#0c4d5e" background-size="cover" background-position="center center" background-repeat="no-repeat">
     <mj-column width="100%">
       <mj-text font-size="16px" line-height="1.6" color="#fff" font-family="Poppins, Arial" font-weight="300" align="center">
Trade Wild.
Get Funded.
       </mj-text>
     </mj-column>
     <mj-column width="100%">

       <mj-text font-size="12px" line-height="1.6" color="#ccc" font-family="Poppins, Arial" font-weight="300" align="center">
         <a href="https://www.safarifunded.com/terms" style="color:#ccc">Terms of Use</a> | <a href="https://www.safarifunded.com/rules" style="color:#ccc">Rules</a>
       </mj-text>

     </mj-column>


     <mj-column width="100%">
       <mj-text font-size="12px" line-height="1.6" color="#ccc" font-family="Poppins, Arial" font-weight="300" align="center">
         ${EMAIL_FOOTER_TEXT}
       </mj-text>
     </mj-column>

   </mj-section>
   <mj-section></mj-section>
`;

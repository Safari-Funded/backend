import { Types } from "mongoose";
import { CertificateType } from "../certificate.model";

export interface ICreateCertificatePayload {
  user: Types.ObjectId | string;
  challenge_account: Types.ObjectId;
  type: CertificateType;
  payout?: Types.ObjectId;
  issued_at?: Date;
}

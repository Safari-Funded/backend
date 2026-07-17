import { IManager } from "../../manager/staff/models";
import { IUser } from "../../user/models";

export interface EmailAttachment {
  filename: string;
  path: string;
}
export interface EmailInterface {
  to: string | string[];
  subject: string;
  html: any;
  attachments?: EmailAttachment[];
}
export interface EmailParams {
  user: IUser | IManager;
  params?: any;
}

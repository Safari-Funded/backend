import { IManager } from "../../manager/staff/models";
import { IUser } from "../../user/models";

export interface EmailInterface {
  to: string | string[];
  subject: string;
  html: any;
}
export interface EmailParams {
  user: IUser | IManager;
  params?: any;
}

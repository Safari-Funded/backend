import { IUser } from "../../user/models";

export interface EmailInterface {
  to: string | string[];
  subject: string;
  html: any;
}
export interface EmailParams {
  user: IUser;
  params?: any;
}

import { HydratedDocument, model, Model, Schema, Types } from "mongoose";

export enum ExnessAccountStatus {
  AVAILABLE = "available",
  ASSIGNED = "assigned",
  RETIRED = "retired",
}

export type IExnessAccount = HydratedDocument<{
  login: number; // MT5 login / Exness account id
  server: string;
  account_size: number;
  /** AES-256-GCM encrypted trader password */
  password_enc: string;
  /** AES-256-GCM encrypted investor (read-only) password, optional */
  investor_password_enc?: string | null;
  status: ExnessAccountStatus;
  assigned_to_user?: Types.ObjectId | null;
  assigned_to_order?: Types.ObjectId | null;
  assigned_at?: Date | null;
  created_at: Date;
  updated_at: Date;
}>;

const ExnessAccountSchema = new Schema<IExnessAccount>(
  {
    login: { type: Number, required: true, unique: true, index: true },
    server: { type: String, required: true },
    account_size: { type: Number, required: true, index: true },
    password_enc: { type: String, required: true },
    investor_password_enc: { type: String, default: null },
    status: {
      type: String,
      enum: Object.values(ExnessAccountStatus),
      default: ExnessAccountStatus.AVAILABLE,
      index: true,
    },
    assigned_to_user: { type: Schema.Types.ObjectId, ref: "User", default: null },
    assigned_to_order: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      default: null,
      index: true,
    },
    assigned_at: { type: Date, default: null },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    // never leak encrypted secrets through API responses
    toJSON: {
      virtuals: true,
      versionKey: false,
      transform: (_doc, ret: any) => {
        delete ret.password_enc;
        delete ret.investor_password_enc;
        return ret;
      },
    },
  },
);

const ExnessAccount = model<IExnessAccount, Model<IExnessAccount>>(
  "ExnessAccount",
  ExnessAccountSchema,
);
export default ExnessAccount;

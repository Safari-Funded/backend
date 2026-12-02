import { ClientSession, Types } from "mongoose";
import httpStatus from "http-status";
import { ApplicationError } from "../../../handlers";
import { ENV } from "../../../config";
import { decryptSecret, encryptSecret } from "../crypto";
import ExnessAccount, {
  ExnessAccountStatus,
  IExnessAccount,
} from "./exness-account.model";

export interface PoolImportRow {
  login: number | string;
  password: string;
  investor_password?: string;
  account_size: number | string;
  server?: string;
}

class ExnessPoolService {
  /** Bulk-add pre-created Exness MT5 accounts. Duplicate logins are skipped. */
  async importAccounts(rows: PoolImportRow[]) {
    const result = { inserted: 0, skipped: [] as { login: number | string; reason: string }[] };
    for (const row of rows) {
      const login = Number(row.login);
      const size = Number(row.account_size);
      if (!Number.isInteger(login) || login <= 0 || !row.password || !(size > 0)) {
        result.skipped.push({ login: row.login, reason: "invalid row" });
        continue;
      }
      try {
        await ExnessAccount.create({
          login,
          server: row.server || ENV.MT5_SERVER_NAME,
          account_size: size,
          password_enc: encryptSecret(row.password),
          investor_password_enc: row.investor_password
            ? encryptSecret(row.investor_password)
            : null,
        });
        result.inserted++;
      } catch (e: any) {
        result.skipped.push({
          login,
          reason: e?.code === 11000 ? "duplicate login" : e?.message,
        });
      }
    }
    return result;
  }

  /**
   * Atomically claim one free account of the right size. Must run inside the
   * purchase transaction so a failed purchase releases the account again.
   */
  async assign(params: {
    accountSize: number;
    userId: Types.ObjectId;
    orderId: Types.ObjectId;
    session: ClientSession;
  }): Promise<IExnessAccount> {
    const account = await ExnessAccount.findOneAndUpdate(
      { account_size: params.accountSize, status: ExnessAccountStatus.AVAILABLE },
      {
        $set: {
          status: ExnessAccountStatus.ASSIGNED,
          assigned_to_user: params.userId,
          assigned_to_order: params.orderId,
          assigned_at: new Date(),
        },
      },
      { new: true, sort: { created_at: 1 }, session: params.session },
    );
    if (!account) {
      throw new ApplicationError(
        `No free Exness accounts of size ${params.accountSize} in the pool. Upload more accounts.`,
        httpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return account;
  }

  getCredentials(account: IExnessAccount) {
    return {
      login: account.login,
      server: account.server,
      password: decryptSecret(account.password_enc),
      investor_password: account.investor_password_enc
        ? decryptSecret(account.investor_password_enc)
        : null,
    };
  }

  async stock() {
    return ExnessAccount.aggregate([
      { $match: { status: ExnessAccountStatus.AVAILABLE } },
      { $group: { _id: "$account_size", available: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);
  }
}
export default new ExnessPoolService();

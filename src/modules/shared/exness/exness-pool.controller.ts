import { Request, Response } from "express";
import fs from "fs";
import httpStatus from "http-status";
import { parse } from "csv-parse/sync";
import { ApplicationError, sendError, sendSuccess } from "../../../handlers";
import exnessPoolService, { PoolImportRow } from "./exness-pool.service";
import ExnessAccount, { ExnessAccountStatus } from "./exness-account.model";

class ExnessPoolController {
  /** POST multipart "file": CSV with header login,password,investor_password,account_size,server */
  importCsv = async (req: Request, res: Response) => {
    const file = (req as any).file as { path: string } | undefined;
    try {
      if (!file) {
        throw new ApplicationError("CSV file is required", httpStatus.BAD_REQUEST);
      }
      const rows = parse(fs.readFileSync(file.path), {
        columns: (h: string[]) => h.map((x) => x.trim().toLowerCase()),
        skip_empty_lines: true,
        trim: true,
      });
      const result = await exnessPoolService.importAccounts(rows as PoolImportRow[]);
      return sendSuccess({ res, message: "Import finished", data: result });
    } catch (error) {
      return sendError({ res, error });
    } finally {
      if (file) fs.unlink(file.path, () => {});
    }
  };

  stock = async (_req: Request, res: Response) => {
    try {
      const [available, total, assigned] = await Promise.all([
        exnessPoolService.stock(),
        ExnessAccount.countDocuments(),
        ExnessAccount.countDocuments({ status: ExnessAccountStatus.ASSIGNED }),
      ]);
      return sendSuccess({
        res,
        message: "Pool stock",
        data: { available_by_size: available, total, assigned },
      });
    } catch (error) {
      return sendError({ res, error });
    }
  };
}
export default new ExnessPoolController();

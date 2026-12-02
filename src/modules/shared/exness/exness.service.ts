import crypto from "crypto";
import axios from "axios";
import { ENV } from "../../../config";

/**
 * Read-only Exness Trading API client.
 *
 * !! UNVERIFIED AGAINST A LIVE ACCOUNT !!
 * Confirmed from Exness docs: EXN-API-KEY / EXN-IDEMPOTENCY-KEY / EXN-TIMESTAMP /
 * EXN-SIGN-VERSION / EXN-DATA / EXN-SIGN headers, host discovery at
 * GET /v1/trading/access-point?account_id=…, Ed25519 keys.
 * NOT confirmed: the exact fields inside the EXN-DATA payload and the exact
 * snapshot path / response shape. Both are isolated below (`buildSignedHeaders`
 * and `parseEquity`, EXN_SNAPSHOT_PATH) so they can be corrected in one place
 * after the first sandbox call.
 */

export interface AccountEquity {
  balance: number;
  equity: number;
  usedMargin?: number;
  at: Date;
}

const toPrivateKey = (raw: string): crypto.KeyObject => {
  if (raw.includes("BEGIN")) return crypto.createPrivateKey(raw);
  return crypto.createPrivateKey({
    key: Buffer.from(raw, "base64"),
    format: "der",
    type: "pkcs8",
  });
};

class ExnessService {
  private hostCache = new Map<string, { host: string; at: number }>();

  isConfigured() {
    return Boolean(ENV.EXN_API_KEY && ENV.EXN_PRIVATE_KEY);
  }

  /** Builds the signed EXN-* headers for one request. */
  buildSignedHeaders(method: string, pathWithQuery: string, body = "") {
    if (!ENV.EXN_API_KEY || !ENV.EXN_PRIVATE_KEY) {
      throw new Error("Exness API credentials are not configured");
    }
    const timestamp = Date.now().toString();
    const payload = {
      method: method.toUpperCase(),
      path: pathWithQuery,
      timestamp,
      body_sha256: crypto.createHash("sha256").update(body).digest("hex"),
    };
    const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const sign = crypto
      .sign(null, Buffer.from(data), toPrivateKey(ENV.EXN_PRIVATE_KEY))
      .toString("base64url");
    return {
      "EXN-API-KEY": ENV.EXN_API_KEY,
      "EXN-IDEMPOTENCY-KEY": "",
      "EXN-TIMESTAMP": timestamp,
      "EXN-SIGN-VERSION": "1",
      "EXN-DATA": data,
      "EXN-SIGN": sign,
    };
  }

  private async signedGet<T = any>(host: string, path: string): Promise<T> {
    const res = await axios.get<T>(`${host}${path}`, {
      headers: this.buildSignedHeaders("GET", path),
      timeout: 15_000,
    });
    return res.data;
  }

  /** Per-account regional host, cached for 6h. */
  async discoverHost(accountId: string | number): Promise<string> {
    const key = String(accountId);
    const hit = this.hostCache.get(key);
    if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.host;

    const path = `/v1/trading/access-point?account_id=${encodeURIComponent(key)}`;
    const data: any = await this.signedGet(ENV.EXN_GATEWAY_URL, path);
    const raw: string | undefined =
      data?.host ?? data?.url ?? data?.access_point ?? data?.data?.host;
    if (!raw) throw new Error("Exness access-point response had no host");
    const host = raw.startsWith("http") ? raw : `https://${raw}`;
    this.hostCache.set(key, { host, at: Date.now() });
    return host;
  }

  /** Tolerant parser: accepts flat or nested { equity, balance, used_margin }. */
  parseEquity(data: any): AccountEquity {
    const src = data?.account_state ?? data?.data ?? data?.account ?? data;
    const num = (...keys: string[]) => {
      for (const k of keys) {
        const v = src?.[k];
        if (v !== undefined && v !== null && !Number.isNaN(Number(v)))
          return Number(v);
      }
      return undefined;
    };
    const equity = num("equity");
    const balance = num("balance");
    if (equity === undefined || balance === undefined) {
      throw new Error("Exness snapshot missing balance/equity");
    }
    return {
      balance,
      equity,
      usedMargin: num("used_margin", "usedMargin", "margin"),
      at: new Date(),
    };
  }

  async getAccountEquity(accountId: string | number): Promise<AccountEquity> {
    const host = await this.discoverHost(ENV.EXN_ACCESS_ACCOUNT_ID ?? accountId);
    const path = ENV.EXN_SNAPSHOT_PATH.replace(
      "{account_id}",
      encodeURIComponent(String(accountId)),
    );
    return this.parseEquity(await this.signedGet(host, path));
  }
}

export default new ExnessService();

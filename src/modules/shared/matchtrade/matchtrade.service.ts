import axios, { AxiosInstance } from "axios";
import { ENV } from "../../../config";
import {
  ChallengeGroup,
  ChallengePhases,
} from "../../../modules/challenge/types";
import {
  MatchTradeChallenges,
  MatchTradeSystemUuid,
  MatchTradeWithdrawalPaymentGatewayUuid,
} from "./constants";
import {
  ACCOUNT_SIZES,
  AccountSizeMap,
  AccountSizes,
} from "../../../modules/challenge/constants";
import {
  ChangeMatchTradePassword,
  CreateMatchTradeUserAccount,
  IMatchTradePropAccount,
  IMtrBulkAccountItem,
  IMtrTradingAccount,
  IMtrTradingTargets,
  MatchTradeAccount,
  MatchTradeAccountInfo,
  MatchTradeAccountList,
  MatchTradeAccountState,
  MatchTradePropList,
  MatchTradeStandardPhaseSteps,
  NewMtrAccount,
} from "./types";
import { format, startOfDay } from "date-fns";
import { IUser } from "../../../modules/user/models";
import { generateStrongPassword } from "../../../helpers";
import { ApplicationError } from "../../../handlers";
import httpStatus from "http-status";
import emailService from "../../../modules/email/email.service";
import { AccountCredentialsTemplate } from "../../../modules/email/templates";
import { ThrowAxiosError } from "../../../handlers";

export class MatchtradeService {
  private readonly api: AxiosInstance;
  constructor() {
    this.api = axios.create({
      baseURL: ENV.MATCHTRADE_ENDPOINT,
      timeout: 30000,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: ENV.MATCHTRADE_KEY,
      },
    });
  }
  getChallengeId({
    accountSize,
    challengeGroup,
  }: {
    accountSize: AccountSizes;
    challengeGroup: ChallengeGroup;
  }): string {
    const accountChallenge = MatchTradeChallenges[challengeGroup];
    if (!accountChallenge) {
      throw new Error(`Unsupported challenge group: ${challengeGroup}`);
    }
    const sizeKey = AccountSizeMap[accountSize];

    if (!sizeKey) {
      throw new Error("Invalid account size");
    }
    const challengeId =
      accountChallenge[sizeKey as keyof typeof accountChallenge];
    if (!challengeId) {
      throw new Error(
        `Account size ${sizeKey} is not supported for ${challengeGroup}`,
      );
    }

    return challengeId;
  }
  async isAccountExist(email: string): Promise<MatchTradeAccount | null> {
    try {
      const response = await this.api.get(`/v1/accounts/by-email/${email}`);
      return response.data;
    } catch (error: any) {
      console.error(
        `Error fetching account by email: ${email}`,
        error?.message,
      );
      return null;
    }
  }

  private async verifyEmail(accountUuid: string) {
    try {
      const response = await this.api.patch(`/v1/accounts/${accountUuid}`, {
        verificationStatus: "VERIFIED",
      });
      return response.data;
    } catch (error: any) {
      throw ThrowAxiosError(
        error,
        "Something went wrong while verifying email",
      );
    }
  }
  async createMatchTradeAccount(
    createDto: CreateMatchTradeUserAccount,
  ): Promise<MatchTradeAccount> {
    try {
      const response = await this.api.post("/v1/accounts", createDto);
      return response.data;
    } catch (error: any) {
      throw ThrowAxiosError(error, "Failed to MTR account");
    }
  }
  async changeAccountPassword(updateDto: ChangeMatchTradePassword) {
    try {
      const user = await this.isAccountExist(updateDto.email);
      if (user) {
        await this.api.post(`/v1/change-password`, {
          accountUuid: user?.uuid,
          newPassword: updateDto.newPassword,
        });
      } else {
        throw new Error("Something went wrong, try again");
      }
    } catch (error) {
      throw ThrowAxiosError(error, "Failed to change account password");
    }
  }
  async getTradingAccounts({
    size = 5,
    page = 0,
    from,
  }: {
    size?: number;
    page?: number;
    from?: string;
  } = {}): Promise<MatchTradeAccountList | undefined> {
    const params: any = {
      size,
      page,
    };
    if (from !== undefined) {
      const start = startOfDay(new Date(from));
      params.from = format(new Date(start), "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'");
    }
    const response = await this.api.get("/v1/trading-accounts", { params });
    const { content, ...others } = response.data;
    const data = {
      accounts: content,
      pagination: others,
    } as MatchTradeAccountList;
    if (data.accounts) {
      return data;
    } else {
      return;
    }
  }
  async getSingleTradingAccount(
    accountUuid: string,
  ): Promise<MatchTradeAccountInfo | null> {
    try {
      const response = await this.api.get(`/v1/prop/accounts/${accountUuid}`);
      return response.data;
    } catch (error) {
      throw ThrowAxiosError(error, "Failed to get trading account");
    }
  }
  async getTradingAccountByLogin(
    login_id: number,
  ): Promise<IMtrTradingAccount> {
    const response = await this.api.get(`/v1/trading-account`, {
      params: {
        systemUuid: MatchTradeSystemUuid,
        login: login_id,
      },
    });
    return response.data;
  }
  async getSinglePropTradingAccount(
    accountUuid: string,
  ): Promise<IMatchTradePropAccount | null> {
    try {
      const response = await this.api.get(
        `/v2/prop/prop-accounts/${accountUuid}`,
      );
      return response.data;
    } catch (error) {
      throw ThrowAxiosError(error, "Failed to get prop account");
    }
  }
  async getAllPropAccounts({
    size = 5,
    page = 0,
    login,
    from,
  }: {
    size?: number;
    page?: number;
    login?: number;
    from?: string;
  } = {}): Promise<MatchTradePropList | undefined> {
    try {
      const params: any = { size, page };
      if (login !== undefined) {
        params.search = login;
      }
      if (from !== undefined) {
        const start = startOfDay(new Date(from));
        params.from = format(new Date(start), "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'");
      }

      const response = await this.api.get("/v1/prop/accounts", { params });
      const { content, ...others } = response.data;
      const data = {
        propAccounts: content,
        pagination: others,
      } as MatchTradePropList;
      if (data.propAccounts) {
        return data;
      } else {
        return undefined;
      }
    } catch (error: any) {
      console.error("Error getting MatchTrade prop accounts:", error?.message);
      return undefined;
    }
  }
  async getBulkPropAccounts({
    logins = [],
  }: {
    logins?: number[];
  }): Promise<IMtrBulkAccountItem[]> {
    try {
      const { data } = await this.api.post("/v1/trading-accounts", {
        systemUuid: MatchTradeSystemUuid,
        logins,
        includeLocked: true,
        includeBlocked: true,
      });

      return data?.content ?? [];
    } catch (error: any) {
      console.error(
        "Error getting Bulk MatchTrade prop accounts:",
        error?.message,
      );
      return [];
    }
  }
  async createAndReturnAccountUuid(
    user: IUser,
    password = generateStrongPassword(),
  ): Promise<MatchTradeAccount> {
    try {
      const accountExists = await this.isAccountExist(user.email);
      if (accountExists) {
        return accountExists;
      }
      const createdUser = await this.createMatchTradeAccount({
        email: user.email,
        password,
        clientType: "RETAIL",
        personalDetails: {
          firstname: user.first_name,
          lastname: user.last_name,
        },
        contactDetails: {
          phoneNumber: user.phone_number,
        },
        addressDetails: {
          country: user.country.toString(),
          // state: "",
          // city: "",
          // address: "",
        },
      });
      await this.verifyEmail(createdUser?.uuid);
      emailService.useEmailQueue({
        to: createdUser.email,
        subject: "Trading Platform Credentials",
        html: AccountCredentialsTemplate({
          user,
          params: { password },
        }),
      });

      return {
        ...createdUser,
        password,
      };
    } catch (error: any) {
      throw ThrowAxiosError(error, "Failed to create account");
    }
  }
  async enrollForChallenge({
    challengeId,
    user,
    phaseStep,
  }: {
    challengeId: string;
    user: IUser;
    phaseStep?: number;
  }): Promise<NewMtrAccount> {
    try {
      if (!user.mtr_ref)
        throw new ApplicationError(
          "Failed to enroll for challenge",
          httpStatus.INTERNAL_SERVER_ERROR,
        );
      const accountUuid = user.mtr_ref;

      const phaseStepQuery =
        phaseStep !== undefined ? `&phaseStep=${phaseStep}` : "";
      const url = `/v1/prop/accounts?instantlyActive=true${phaseStepQuery}`;
      console.log(url);
      const response = await this.api.post(url, {
        challengeId,
        accountUuid,
      });
      console.log(response.data);
      return response.data;
    } catch (error) {
      throw ThrowAxiosError(error, "Error enrolling for challenge.");
    }
  }
  async getTradingTargets(accountUuid: string): Promise<IMtrTradingTargets> {
    const response = await this.api.get(
      `/v1/prop/accounts/${accountUuid}/challenge-statistics`,
    );
    return response.data;
  }
  async updatePropAccount({
    challengeUuid,
    accountUuid,
    phaseStep,
    tradingDays = 0,
  }: {
    challengeUuid: string;
    accountUuid: string;
    phaseStep: number;
    tradingDays?: number;
  }): Promise<void> {
    try {
      await this.api.put(`/v2/prop/prop-accounts/${accountUuid}`, {
        challengeUuid,
        phaseStep,
        tradingDays,
        status: MatchTradeAccountState.ACTIVE,
      });
    } catch (error: any) {
      throw ThrowAxiosError(
        error,
        "Failed to update account. Please try again later.",
      );
    }
  }
  async updatePropAccountStatus({
    accountUuid,
    status,
  }: {
    accountUuid: string;
    status: MatchTradeAccountState;
  }): Promise<void> {
    try {
      const mtrAccount = await this.getSingleTradingAccount(accountUuid);
      if (!mtrAccount) {
        throw new ApplicationError(
          "Trading Account could not be found for update",
          httpStatus.NOT_FOUND,
        );
      }
      await this.api.put(`/v2/prop/prop-accounts/${accountUuid}`, {
        challengeUuid: mtrAccount.challengeId,
        phaseStep: mtrAccount.phaseStep,
        status,
      });
    } catch (error: any) {
      throw ThrowAxiosError(
        error,
        "Failed to update account. Please try again later.",
      );
    }
  }
  async manualWithdrawal({
    accountUuid,
    amount,
  }: {
    accountUuid: string;
    amount: number;
  }): Promise<{
    uuid: string;
    created: string;
    status: string;
    transactionInfo: {
      amount: number | null;
      netAmount: number | null;
      currency: string;
    };
  }> {
    try {
      const systemUuid = MatchTradeSystemUuid;
      const paymentGatewayUuid = MatchTradeWithdrawalPaymentGatewayUuid;

      const { data } = await this.api.post(
        `/v2/prop/prop-accounts/${accountUuid}/payments/withdrawals/manual`,
        {
          systemUuid,
          paymentGatewayUuid,
          amount,
          comment: "MANUAL ACCOUNT WITHDRAWAL VIA API",
          currency: "USD",
        },
      );

      return data;
    } catch (error) {
      throw ThrowAxiosError(error, "Failed to process manual withdrawal");
    }
  }
}
export default new MatchtradeService();

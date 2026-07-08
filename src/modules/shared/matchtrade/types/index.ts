export enum MatchTradeAccountStatus {
  ACTIVE_FUNDED = "ACTIVE_FUNDED",
  ACTIVE_PARTICIPATING_IN_CHALLENGE = "ACTIVE_PARTICIPATING_IN_CHALLENGE",
  LOCKED_FAILED_CHALLENGE = "LOCKED_FAILED_CHALLENGE",
  CREATED_NOT_YET_PAID_CHALLENGE_FEE = "CREATED_NOT_YET_PAID_CHALLENGE_FEE",
}

export enum MatchTradeStandardPhaseSteps {
  PHASE_1 = 1,
  PHASE_2 = 2,
  PHASE_3 = 3,
}
export enum MatchTradeAccountState {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
  PENDING = "PENDING",
  LOCKED = "LOCKED",
}

export interface IMtrTradingTargets {
  tradingAccountId: string;
  login: number;
  name: string;
  challengeName: string;
  phaseName: string;
  creationDate: string;
  initialBalance: number;
  maxDailyLoss: { current: number; target: number };
  maxLoss: { current: number; target: number };
  profitTarget: { current: number; target: number };
  profit: number | null;
  currency: string;
  isFunded: boolean;
  daysTraded: number;
  activeDays: number;
}
export interface NewMtrAccount {
  id: string;
  brokerId: number;
  login: number;
  email: string;
  created: string;
  challengeDetails: {
    challengeUuid: string;
    phaseStep: number;
    status: string;
    daysTraded: number;
    endOfDayBalanceSnapshot: number;
    isReadyForEvaluation: boolean;
    challengeTargets: {
      maxDailyLoss: number;
      maxLoss: number;
      profitTarget: number;
      maxDailyLossEquityLevel: number;
      maxLossEquityLevel: number;
      profitTargetEquityLevel: number;
    };
  };
}
export interface MatchTradeFinanceInfo {
  balance: number;
  equity: number;
  profit: number;
  netProfit: number;
  margin: number;
  freeMargin: number;
  marginLevel: number;
  credit: number;
  currency: string;
  currencyPrecision: number;
  systemUuid: string;
  [key: string]: any;
}
export interface MatchTradeAccountInfo {
  accountId: string;
  login: number;
  name: string;
  email: string;
  created: string;
  challengeName: string;
  challengeId: string;
  phaseName: string;
  phaseStep: number;
  status: MatchTradeAccountState | MatchTradeAccountStatus;
  tradingDays: number;
}
export interface IMatchTradePropAccount {
  uuid: string;
  login: number;
  name: string;
  email: string;
  crmAccountUuid: string;
  created: string;
  updated: string;
  challengeName: string;
  challengeUuid: string;
  phaseName: string;
  phaseStep: number;
  status: MatchTradeAccountStatus;
  readyForEvaluation: boolean;
}
export interface MatchTradePropList {
  propAccounts: MatchTradeAccountInfo[];
  pagination: MatchTradePropPagination;
}
export interface MatchTradeAccountList {
  accounts: IMtrTradingAccount[];
  pagination: MatchTradePropPagination;
}
export interface MatchTradePropPagination {
  totalPages: number;
  totalElements: number;
  number: number;
  size: number;
}
export type IMtrPropTradingAccess =
  | "FULL"
  | "CLOSE_ONLY"
  | "TRADING_DISABLED"
  | "TRADING_AND_LOGIN_DISABLED";
export interface IMtrBulkAccountItem {
  login: number;
  email: string;
  group: string;
  leverage: number;
  created: string;
  accountType: string;
  access: IMtrPropTradingAccess;
  financeInfo: MatchTradeFinanceInfo;
}
export interface IMtrTradingAccount {
  uuid: string;
  login: string;
  created: string;
  accountInfo: {
    uuid: string;
    email: string;
  };
  offerUuid: string;
  systemUuid: string;
  financeInfo: MatchTradeFinanceInfo;
}

export interface MatchTradeClosedPositions {
  id: string;
  openTime: string;
  openPrice: number;
  symbol: string;
  alias: string;
  volume: number;
  stopLoss: number;
  takeProfit: number;
  time: string;
  closePrice: number;
  commission: number;
  swap: number;
  profit: number;
  side: string;
  netProfit: number;
  closingOrderID: string;
}

interface Passport {
  number: string;
  country: string;
}

interface PersonalDetails {
  firstname: string;
  lastname: string;
  dateOfBirth: string;
  citizenship: string;
  language: string;
  maritalStatus: string;
  passport: Passport;
  taxIdentificationNumber: string;
}

interface ToContact {
  toContactDate: string;
  alreadyContacted: boolean;
}

interface ContactDetails {
  phoneNumber: string;
  faxNumber: string;
  toContact: ToContact;
}

interface AccountManager {
  uuid: string;
  email: string;
  name: string;
}

interface CrmUserScope {
  branchScope: string[];
  managerPools: string[];
}

interface AccountConfiguration {
  partnerId: string | null;
  branchUuid: string;
  roleUuid: string;
  accountManager: AccountManager;
  ibParentTradingAccountUuid: string;
  crmUserScope: CrmUserScope;
  accountTypeContact: boolean;
}

interface AddressDetails {
  country: string;
  state: string;
  city: string;
  postCode: string;
  address: string;
}

interface BankingDetails {
  bankAddress: string;
  bankSwiftCode: string;
  bankAccount: string;
  bankName: string;
  accountName: string;
}

interface LeadDetails {
  statusUuid: string;
  source: string;
  providerUuid: string;
  becomeActiveClientTime: string;
}

export interface MatchTradeAccount {
  uuid: string;
  oneTimeToken: string;
  created: string;
  updated: string;
  email: string;
  verificationStatus:
    | "NEW"
    | "VERIFIED"
    | "REJECTED"
    | "UNVERIFIED"
    | "PENDING_VERIFICATION"
    | "BLOCKED";
  type: "RETAIL" | "PROFESSIONAL" | "EXPERIENCED";
  personalDetails: PersonalDetails;
  contactDetails: ContactDetails;
  accountConfiguration: AccountConfiguration;
  addressDetails: AddressDetails;
  bankingDetails: BankingDetails;
  leadDetails: LeadDetails;
  password?: string;
}

export interface CreateMatchTradeUserAccount {
  email: string;
  password: string;
  clientType: "RETAIL";
  personalDetails: {
    firstname: string;
    lastname: string;
  };
  contactDetails: {
    phoneNumber: string;
  };
  addressDetails: {
    country: string;
    state?: string;
    city?: string;
    address?: string;
  };
}

export interface ChangeMatchTradePassword {
  email: string;
  newPassword: string;
}

export interface MatchTradeEnrollment {
  challengeId: string;
}

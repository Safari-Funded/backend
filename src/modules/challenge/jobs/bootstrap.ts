import "../workers/account-sync.worker";
import "../jobs/account-sync.scheduler";
import { startAccountSyncScheduler } from "../jobs/account-sync.scheduler";
startAccountSyncScheduler().catch((err) => console.log(err));
import "./exness-equity-monitor";
import { startExnessEquityMonitor } from "./exness-equity-monitor";
startExnessEquityMonitor().catch((err) => console.log(err));

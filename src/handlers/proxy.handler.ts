import axios, { AxiosRequestConfig, AxiosResponse, Method } from "axios";
import { HttpsProxyAgent } from "https-proxy-agent";
import { ENV } from "../config";

interface ProxyRequestOptions<T = unknown> {
  url: string;
  method?: Method;
  data?: T;
  headers?: Record<string, string>;
  timeout?: number;
  maxRedirects?: number;
  config?: AxiosRequestConfig<T>;
}

const proxyAgent = ENV.QUOTAGUARDSTATIC_URL
  ? new HttpsProxyAgent(ENV.QUOTAGUARDSTATIC_URL)
  : undefined;

export const useProxyRequest = async <TResponse = unknown, TData = unknown>({
  url,
  method = "GET",
  data,
  headers,
  timeout = 10_000,
  maxRedirects = 10,
  config,
}: ProxyRequestOptions<TData>): Promise<AxiosResponse<TResponse>> => {
  const axiosConfig: AxiosRequestConfig<TData> = {
    url,
    method,
    data,
    headers,
    timeout,
    maxRedirects,
    ...config,
  };

  if (proxyAgent) {
    axiosConfig.httpAgent = proxyAgent;
    axiosConfig.httpsAgent = proxyAgent;
  }

  return axios.request<TResponse>(axiosConfig);
};

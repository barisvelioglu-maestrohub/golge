import { IStorageProvider } from "./types";
import { LocalStorageProvider } from "./local";

type ProviderFactory = () => IStorageProvider;

const providers: Record<string, ProviderFactory> = {
  local: () => new LocalStorageProvider(),
};

export function registerStorageProvider(name: string, factory: ProviderFactory) {
  providers[name] = factory;
}

let instance: IStorageProvider | null = null;

export function getStorageProvider(): IStorageProvider {
  if (instance) return instance;

  const providerName = process.env.STORAGE_PROVIDER || "local";
  const factory = providers[providerName];

  if (!factory) {
    throw new Error(
      `Unknown storage provider: "${providerName}". Available: ${Object.keys(providers).join(", ")}`
    );
  }

  instance = factory();
  return instance;
}

export type { IStorageProvider } from "./types";

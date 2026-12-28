/** Déclarations minimales pour eureka-js-client (la bibliothèque n'en fournit pas). */
declare module 'eureka-js-client' {
  export interface EurekaInstanceInfo {
    app: string;
    ipAddr: string;
    hostName: string;
    status: string;
    port: { $: number; '@enabled': boolean | string };
  }

  export interface EurekaConfig {
    instance: Record<string, unknown>;
    eureka: Record<string, unknown>;
    logger?: {
      debug: (m: string) => void;
      info: (m: string) => void;
      warn: (m: string) => void;
      error: (m: string) => void;
    };
  }

  export class Eureka {
    constructor(config: EurekaConfig);
    start(callback?: (err?: Error) => void): void;
    stop(callback?: () => void): void;
    getInstancesByAppId(appId: string): EurekaInstanceInfo[];
  }
}

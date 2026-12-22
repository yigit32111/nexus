import pkg from "../../package.json" with {type:"json"};

export const APP_VERSION = pkg.version;
export const APP_TITLE = `NEXUS AI ${APP_VERSION}`;
export const ASSISTANT_NAME = `NEXUS ${APP_VERSION}`;

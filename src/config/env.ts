import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Environment variable ${name} is required`);
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 3000),
  frontendUrl: process.env.FRONTEND_URL ?? "https://farmfront.po56-tank.workers.dev/",
  webAppUrl: process.env.WEB_APP_URL ?? "https://farmfront.po56-tank.workers.dev/",
  databaseLogin: required("POSTGRES_LOGIN"),
  databaseHost: required("POSTGRES_HOST"),
  databasePort: Number(required("POSTGRES_PORT")),
  databaseName: required("POSTGRES_DATABASE_NAME"),
  databasePassword: required("POSTGRES_PASSWORD"),
  tgApiKey: required("TG_API_KEY"),
  vkApiKey: required("VK_API_KEY"),
  vkAdminId: Number(required("VK_ADMIN_ID")),
  vkFarmerId: Number(required("VK_FARMER_ID")),
  devTelegramId: process.env.DEV_TELEGRAM_ID ? Number(process.env.DEV_TELEGRAM_ID) : undefined
};

if (!Number.isInteger(env.port) || env.port <= 0) throw new Error("PORT must be a positive integer");
if (!Number.isInteger(env.databasePort) || env.databasePort <= 0) throw new Error("POSTGRES_PORT must be a positive integer");

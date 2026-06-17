import "dotenv/config";

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: required("JWT_SECRET", "dev-secret-change-me"),
  databaseUrl: required("DATABASE_URL"),
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
  authDir: process.env.WHATSAPP_AUTH_DIR ?? "./whatsapp-auth",
};

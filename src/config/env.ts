import dotenv from 'dotenv';

dotenv.config();

const parseOrigins = (raw: string | undefined): string[] => {
  if (!raw) return ['http://localhost:4321', 'http://localhost:5173'];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

export const env = {
  port: Number(process.env.PORT || 8080),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || 'dev-insecure-jwt-secret-change-in-env',
  jwtExpiresIn: Number(process.env.JWT_EXPIRES_IN || 86400),
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
  publicCmsUrl: (process.env.PUBLIC_CMS_URL || 'http://localhost:8080').replace(/\/$/, ''),
  frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:4321').replace(/\/$/, ''),
  generatorApiUrl: (process.env.GENERATOR_API_URL || '').replace(/\/$/, ''),
  generatorApiKey: process.env.GENERATOR_API_KEY || '',
  metricsApiUrl: (process.env.METRICS_API_URL || '').replace(/\/$/, ''),
  metricsAdminApiKey: process.env.METRICS_ADMIN_API_KEY || '',
  internalCronSecret: process.env.INTERNAL_CRON_SECRET || '',
  adminBootstrapEmail: process.env.ADMIN_BOOTSTRAP_EMAIL || '',
  adminBootstrapName: process.env.ADMIN_BOOTSTRAP_NAME || 'Citlali · Administradora',
  adminBootstrapPassword: process.env.ADMIN_BOOTSTRAP_PASSWORD || '',
};

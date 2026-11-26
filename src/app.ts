import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import { requestLogger } from './middleware/request-logger';
import { errorHandler } from './middleware/error-handler';
import { modulesRouter } from './modules';
import { healthHandler } from './modules/system/health.controller';

export const app = express();

// Global Middleware
app.use(cors());
app.use(express.json());
app.use(requestLogger);

// System Health Check (/health)
app.get('/health', healthHandler);

// Feature Modules (/api/v1/...)
app.use(env.API_PREFIX, modulesRouter);

// Centralized Error Handler
app.use(errorHandler);

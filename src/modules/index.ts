import { Router } from 'express';
import { documentRoutes } from './documents/document.routes';

export const modulesRouter = Router();

// Mount Feature Modules
modulesRouter.use('/documents', documentRoutes);

// Future modules:
// modulesRouter.use('/notifications', notificationRoutes);
// modulesRouter.use('/audit', auditRoutes);


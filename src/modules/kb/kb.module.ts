import { Module } from '@nestjs/common';
import { KbDirectoryController } from './controllers/directory.controller.js';
import { KbDocumentController } from './controllers/document.controller.js';
import { KbFavoriteController } from './controllers/favorite.controller.js';
import { KbHomeController } from './controllers/home.controller.js';
import { KbNotificationController } from './controllers/notification.controller.js';
import { KbOrganizationController } from './controllers/organization.controller.js';
import { KbPermissionController } from './controllers/permission.controller.js';
import { KbPreviewController } from './controllers/preview.controller.js';
import { KbReviewController } from './controllers/review.controller.js';
import { KbSearchController } from './controllers/search.controller.js';
import { KbStore } from './data/kb-store.js';
import { AdminGuard } from './guards/admin.guard.js';
import { DifyFileClient } from './services/dify-file.client.js';
import { KbDirectoryService } from './services/directory.service.js';
import { KbDocumentService } from './services/document.service.js';
import { KbHomeService } from './services/home.service.js';
import { KbNotificationService } from './services/notification.service.js';
import { KbOrganizationService } from './services/organization.service.js';
import { KbPermissionService } from './services/permission.service.js';
import { KbPreviewService } from './services/preview.service.js';
import { KbReviewService } from './services/review.service.js';
import { KbSearchService } from './services/search.service.js';

@Module({
  controllers: [
    KbHomeController,
    KbSearchController,
    KbDirectoryController,
    KbPreviewController,
    KbPermissionController,
    KbOrganizationController,
    KbFavoriteController,
    KbDocumentController,
    KbReviewController,
    KbNotificationController,
  ],
  providers: [
    KbStore,
    AdminGuard,
    DifyFileClient,
    KbHomeService,
    KbSearchService,
    KbDirectoryService,
    KbPreviewService,
    KbPermissionService,
    KbOrganizationService,
    KbDocumentService,
    KbReviewService,
    KbNotificationService,
  ],
  exports: [KbStore],
})
export class KbModule {}

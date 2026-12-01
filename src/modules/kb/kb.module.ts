import { Module } from '@nestjs/common';
import { KbDirectoryController } from './controllers/directory.controller.js';
import { KbFavoriteController } from './controllers/favorite.controller.js';
import { KbHomeController } from './controllers/home.controller.js';
import { KbOrganizationController } from './controllers/organization.controller.js';
import { KbPermissionController } from './controllers/permission.controller.js';
import { KbPreviewController } from './controllers/preview.controller.js';
import { KbSearchController } from './controllers/search.controller.js';
import { KbStore } from './data/kb-store.js';
import { KbDirectoryService } from './services/directory.service.js';
import { KbHomeService } from './services/home.service.js';
import { KbOrganizationService } from './services/organization.service.js';
import { KbPermissionService } from './services/permission.service.js';
import { KbPreviewService } from './services/preview.service.js';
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
  ],
  providers: [
    KbStore,
    KbHomeService,
    KbSearchService,
    KbDirectoryService,
    KbPreviewService,
    KbPermissionService,
    KbOrganizationService,
  ],
  exports: [KbStore],
})
export class KbModule {}

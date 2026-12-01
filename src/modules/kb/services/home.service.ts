import { Injectable } from '@nestjs/common';
import {
  LATEST_ITEMS,
  QUICK_LINKS,
  QUICK_QUERIES,
  RECOMMENDATIONS,
} from '../data/kb-mock.data.js';

@Injectable()
export class KbHomeService {
  recommendations() {
    return RECOMMENDATIONS;
  }

  latest() {
    return LATEST_ITEMS;
  }

  quickQueries() {
    return QUICK_QUERIES;
  }

  quickLinks() {
    return QUICK_LINKS;
  }
}

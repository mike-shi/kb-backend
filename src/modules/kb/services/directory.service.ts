import { Injectable, NotFoundException } from '@nestjs/common';
import {
  DIRECTORY_FILTERS,
  DIRECTORY_ITEMS,
  DIRECTORY_NODES,
  type DirectoryItem,
  type DirectoryNode,
} from '../data/kb-mock.data.js';
import type { DirectoryQueryDto } from '../dto/query.dto.js';

export interface DirectoryTreeResponse {
  tree: DirectoryNodeWithChildren[];
  total: number;
}

export interface DirectoryNodeWithChildren extends DirectoryNode {
  children: DirectoryNodeWithChildren[];
}

@Injectable()
export class KbDirectoryService {
  nodes(): DirectoryNode[] {
    return DIRECTORY_NODES;
  }

  /** 按 parentId 构建层级树（契约限定最多 5 层） */
  tree(): DirectoryTreeResponse {
    const children = new Map<string, DirectoryNode[]>();
    for (const node of DIRECTORY_NODES) {
      const key = node.parentId ?? '__root__';
      const list = children.get(key) ?? [];
      list.push(node);
      children.set(key, list);
    }

    const build = (parentKey: string, depth: number): DirectoryNodeWithChildren[] => {
      if (depth > 5) return [];
      return (children.get(parentKey) ?? []).map((node) => ({
        ...node,
        children: build(node.id, depth + 1),
      }));
    };

    const tree = build('__root__', 1);
    return { tree, total: DIRECTORY_NODES.length };
  }

  filters(): string[] {
    return DIRECTORY_FILTERS;
  }

  items(query: DirectoryQueryDto): DirectoryItem[] {
    if (query.nodeId && !DIRECTORY_NODES.some((node) => node.id === query.nodeId)) {
      throw new NotFoundException('目录节点不存在');
    }
    const kind = query.kind && query.kind !== '全部' ? query.kind : undefined;
    return DIRECTORY_ITEMS.filter((item) => !kind || item.kind === kind);
  }
}

import type { BuildSummaryUser } from './api';
import { escapeHtml } from './format';
import { timeAgo } from './ui';

export interface Post {
  id: number;
  title: string;
  content: string;
  author: BuildSummaryUser;
  build_id: number | null;
  comment_count: number;
  like_count: number;
  created_at: string;
  updated_at: string;
}

export interface Comment {
  id: number;
  post_id: number;
  content: string;
  author: BuildSummaryUser;
  created_at: string;
  updated_at: string;
}

export function postRow(post: Post): string {
  const excerpt = post.content.length > 180 ? `${post.content.slice(0, 180)}…` : post.content;
  return `
    <a href="/foro/${post.id}" class="panel block p-5 transition-colors hover:border-violet-500/60">
      <div class="flex items-start justify-between gap-4">
        <div class="min-w-0">
          <p class="label">@${escapeHtml(post.author.username)} · ${timeAgo(post.created_at)}${post.build_id ? ' · <span class="text-violet-300">Build adjunta</span>' : ''}</p>
          <h2 class="mt-1 text-lg font-semibold">${escapeHtml(post.title)}</h2>
          <p class="mt-1 line-clamp-2 text-sm text-ink-400">${escapeHtml(excerpt)}</p>
        </div>
        <div class="grid shrink-0 gap-1 text-right font-mono text-xs text-ink-400">
          <span><span class="text-rose-400">♥</span> ${post.like_count}</span>
          <span>💬 ${post.comment_count}</span>
        </div>
      </div>
    </a>`;
}

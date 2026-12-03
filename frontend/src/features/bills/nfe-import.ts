import type { NfeImportProposal } from '../../api/types';

export const MAX_NFE_FILE_BYTES = 2 * 1024 * 1024;

export type QueueStatus = 'reading' | 'ready' | 'failed' | 'imported';

export interface QueueItem {
  id: string;
  fileName: string;
  status: QueueStatus;
  proposal?: NfeImportProposal;
  error?: string;
}

export function fileError(file: Pick<File, 'name' | 'size'>): string | null {
  if (!file.name.toLowerCase().endsWith('.xml')) {
    return 'Só arquivos XML da NF-e são aceitos nesta importação';
  }
  if (file.size > MAX_NFE_FILE_BYTES) {
    return 'Arquivo maior que 2 MB';
  }
  return null;
}

export function repeatedInQueue(queue: QueueItem[], item: QueueItem): boolean {
  const key = item.proposal?.accessKey;
  return (
    key !== undefined &&
    queue.some(
      (other) =>
        other.id !== item.id &&
        other.status !== 'failed' &&
        other.proposal?.accessKey === key,
    )
  );
}

export function reviewWarnings(proposal: NfeImportProposal) {
  return proposal.warnings.filter(
    (warning) => warning.code !== 'POSSIBLE_DUPLICATE',
  );
}

export const pendingReviews = (queue: QueueItem[]) =>
  queue.filter((item) => item.status === 'ready').length;

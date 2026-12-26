import type { NotebookCell } from '../ai-lab/types';

export type NotebookChange = {
  before?: NotebookCell;
  added: NotebookCell[];
  index: number;
};

// Decide from the learner's message only. Generated text cannot request a replacement.
export function notebookIntent(text: string, cells: NotebookCell[], selected?: NotebookCell) {
  const q = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replaceAll('đ', 'd')
    .trim();
  if (
    /\b(?:khong|dung|khoi|chua) (?:can |tu |tu dong )?(?:chen|sua|ghi|viet|them|lam|thay|cap nhat)|^(?:ban |claude |xin |lam on )?(?:chi |hay )?(?:goi y|minh hoa|giai thich|phan tich|xem thu|review|nhan xet|vi sao|tai sao|cho xem|hoi dap)\b|\bla gi\b|\b(?:do not|don't|explain|only show)\b/.test(
      q,
    )
  )
    return;
  if (
    /\b(?:chi tra loi|chi can xem|khong tu dong|khong can ghi|dung tu dong|chat only|khong thay doi|khong duoc|chi trong chat)\b/.test(
      q,
    )
  )
    return;
  const number = q.match(/\b(?:o|cell)\s*(?:so\s*)?(\d+)\b/);
  const cell = number ? cells[Number(number[1]) - 1] : selected;
  const modify =
    /\b(?:sua|fix|chinh sua|viet lai|toi uu|thay the|cap nhat|bo sung vao|them vao o|rewrite|replace|update|debug)\b/.test(
      q,
    ) && !/\b(?:o|cell) moi\b/.test(q);
  if (number && !cell) return;
  if (modify && (number || selected)) {
    if (!cell || cell.kind !== 'code' || cell.source.length > 10000) return;
    return { target: cell, replace: true };
  }
  if (
    modify ||
    /\b(?:viet|code|chen|them|tao|lam|lap trinh|ve|cai dat|trien khai|giai|thuc hien|xay dung|implement|create|write|insert|generate|python)\b/.test(
      q,
    )
  ) {
    return {
      target: cell,
      replace: cell?.kind === 'code' && !cell.source.trim() && !/\b(?:o|cell) moi\b/.test(q),
    };
  }
}

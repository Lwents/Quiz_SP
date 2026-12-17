type Option = { id?: unknown; text?: unknown };
export interface AnswerBlock { title: string; lines: string[] }

const same = (a: unknown, b: unknown) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/** The right answer of a question in words, so nobody has to count down to option "I" to read it. */
export function describeAnswer(config: Record<string, any> | null | undefined): AnswerBlock[] {
  if (!config) return [];
  const blocks: AnswerBlock[] = [];
  const options: Option[] = Array.isArray(config.options) ? config.options : [];

  const choice = (value: unknown): string => {
    const index = options.findIndex((option) => same(option.id, value) || same(option.text, value));
    if (index < 0) return typeof value === 'object' ? JSON.stringify(value) : String(value);
    // Options are not lettered on screen, so the answer is the option's own words.
    return String(options[index].text);
  };

  const correct = config.correct;
  if (Array.isArray(correct) && correct.length > 0) {
    blocks.push({ title: correct.length > 1 ? `Đáp án đúng (${correct.length} đáp án)` : 'Đáp án đúng', lines: correct.map(choice) });
  } else if (typeof correct === 'number') {
    const tolerance = Number(config.tolerance) || 0;
    blocks.push({ title: 'Đáp án đúng', lines: [tolerance ? `${correct} (sai số cho phép ±${tolerance})` : String(correct)] });
  } else if (correct !== undefined && correct !== null && correct !== '') {
    blocks.push({ title: 'Đáp án đúng', lines: [choice(correct)] });
  }

  if (Array.isArray(config.accepted_answers) && config.accepted_answers.length > 0) {
    blocks.push({ title: config.accepted_answers.length > 1 ? 'Các đáp án được chấp nhận' : 'Đáp án đúng', lines: config.accepted_answers.map(String) });
  }
  if (Array.isArray(config.correct_order) && config.correct_order.length > 0) {
    blocks.push({ title: 'Thứ tự đúng', lines: config.correct_order.map((item: unknown, i: number) => `${i + 1}. ${choice(item)}`) });
  }
  if (Array.isArray(config.pairs) && config.pairs.length > 0) {
    blocks.push({ title: 'Các cặp ghép đúng', lines: config.pairs.map((pair: { left?: unknown; right?: unknown }) => `${pair.left} → ${pair.right}`) });
  }
  if (blocks.length === 0 && !config.import_review_only) blocks.push({ title: 'Đáp án', lines: ['Câu này chưa có đáp án.'] });
  return blocks;
}

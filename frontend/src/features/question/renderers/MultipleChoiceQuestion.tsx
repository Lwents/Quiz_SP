import React from 'react';
import { MathText } from '../../../shared/components/MathText';
import { QuestionRendererProps } from '../question.types';
import { ChoiceRow } from './ChoiceRow';

export const MultipleChoiceQuestion: React.FC<QuestionRendererProps> = ({ question, value, onChange, disabled }) => {
  const selected: string[] = Array.isArray(value) ? value : [];
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">Chọn tất cả đáp án đúng (có thể có một hoặc nhiều đáp án).</p>
      {(question.config?.options || []).map((option: any) => {
        const checked = selected.includes(option.id);
        return (
          <ChoiceRow key={option.id} type="checkbox" name={`q_${question.id}`} checked={checked} disabled={disabled}
            onChange={() => onChange(checked ? selected.filter((id) => id !== option.id) : [...selected, option.id])}>
            <MathText text={option.text} />
          </ChoiceRow>
        );
      })}
    </div>
  );
};

import React from 'react';
import { QuestionRendererProps } from '../question.types';
import { ChoiceRow } from './ChoiceRow';

export const TrueFalseQuestion: React.FC<QuestionRendererProps> = ({ question, value, onChange, disabled }) => (
  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
    {[true, false].map((option) => (
      <ChoiceRow key={String(option)} type="radio" name={`q_${question.id}`} checked={value === option || value === String(option)} disabled={disabled} onChange={() => onChange(option)}>
        {option ? 'Đúng (True)' : 'Sai (False)'}
      </ChoiceRow>
    ))}
  </div>
);

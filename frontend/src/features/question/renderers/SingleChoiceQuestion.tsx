import React from 'react';
import { MathText } from '../../../shared/components/MathText';
import { QuestionRendererProps } from '../question.types';
import { ChoiceRow } from './ChoiceRow';

const normal = (answer: unknown) => String(answer).trim().toLowerCase();

export const SingleChoiceQuestion: React.FC<QuestionRendererProps> = ({ question, value, onChange, disabled, revealCorrectAnswer = false }) => {
  const correct = question.config?.correct;
  const correctIds = new Set((Array.isArray(correct) ? correct : [correct]).filter((answer: unknown) => answer !== undefined && answer !== null).map(normal));

  return (
    <div className="space-y-3">
      {(question.config?.options || []).map((option: any) => {
        const checked = value === option.id || value === option.text;
        const isCorrect = correctIds.has(normal(option.id)) || correctIds.has(normal(option.text));
        return (
          <ChoiceRow key={option.id} type="radio" name={`q_${question.id}`} checked={checked} disabled={disabled} onChange={() => onChange(option.id)}
            result={!revealCorrectAnswer ? undefined : isCorrect ? 'correct' : checked ? 'wrong' : undefined}>
            <MathText text={option.text} />
          </ChoiceRow>
        );
      })}
    </div>
  );
};

import { apiClient } from '../../shared/api/client';
import { tabRequest } from '../../shared/api/tabRequest';

export const quizRequest = tabRequest(async () => {
  const [quizzes, subjects, attempts, answers] = await Promise.all([
    apiClient.get('/quizzes'),
    apiClient.get('/subjects'),
    apiClient.get('/attempts/my-active').catch(() => ({ data: [] })),
    apiClient.get('/answer-access/mine').catch(() => ({ data: { quiz_ids: [] } })),
  ]);
  return [
    { data: quizzes.data },
    { data: subjects.data },
    { data: attempts.data || [] },
    { data: answers.data || { quiz_ids: [] } },
  ] as const;
}, 'quizzes');

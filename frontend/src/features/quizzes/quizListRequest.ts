import { apiClient } from '../../shared/api/client';
import { tabRequest } from '../../shared/api/tabRequest';

export const quizRequest = tabRequest(() => Promise.all([
  apiClient.get('/quizzes'),
  apiClient.get('/subjects'),
  apiClient.get('/attempts/my-active').catch(() => ({ data: [] })),
  apiClient.get('/answer-access/mine').catch(() => ({ data: { quiz_ids: [] } })),
]));

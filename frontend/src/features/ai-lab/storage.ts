import type { AiNotebook, WorkspaceFile } from './types';

const NB_KEY_PREFIX = 'lwent_ai_colab_notebooks_v1:';
const FILES_KEY_PREFIX = 'lwent_ai_colab_files_v1:';

export const BUILTIN_DATASETS: WorkspaceFile[] = [
  {
    name: 'co2_emissions.csv',
    builtIn: true,
    content: [
      'engine_size,cylinders,fuel_consumption,co2_emissions',
      '1.4,4,6.2,143',
      '1.6,4,6.8,158',
      '1.8,4,7.4,171',
      '2.0,4,8.1,188',
      '2.0,4,8.5,196',
      '2.4,4,9.2,212',
      '2.5,4,9.6,221',
      '3.0,6,10.8,249',
      '3.2,6,11.4,262',
      '3.5,6,11.9,274',
      '3.6,6,12.5,288',
      '4.0,8,13.6,312',
      '4.4,8,14.2,326',
      '5.0,8,15.5,356',
      '5.5,8,16.4,378',
    ].join('\n'),
    size: 280,
  },
  {
    name: 'iris_sample.csv',
    builtIn: true,
    content: [
      'sepal_length,sepal_width,petal_length,petal_width,species',
      '5.1,3.5,1.4,0.2,setosa',
      '4.9,3.0,1.4,0.2,setosa',
      '4.7,3.2,1.3,0.2,setosa',
      '5.0,3.6,1.4,0.2,setosa',
      '5.4,3.9,1.7,0.4,setosa',
      '7.0,3.2,4.7,1.4,versicolor',
      '6.4,3.2,4.5,1.5,versicolor',
      '6.9,3.1,4.9,1.5,versicolor',
      '5.5,2.3,4.0,1.3,versicolor',
      '6.5,2.8,4.6,1.5,versicolor',
      '6.3,3.3,6.0,2.5,virginica',
      '5.8,2.7,5.1,1.9,virginica',
      '7.1,3.0,5.9,2.1,virginica',
      '6.3,2.9,5.6,1.8,virginica',
      '6.5,3.0,5.8,2.2,virginica',
    ].join('\n'),
    size: 465,
  },
];

export function loadSavedNotebooks(userId: string | undefined): AiNotebook[] {
  const key = `${NB_KEY_PREFIX}${userId || 'guest'}`;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveNotebooks(userId: string | undefined, notebooks: AiNotebook[]): void {
  const key = `${NB_KEY_PREFIX}${userId || 'guest'}`;
  try {
    // Strip huge base64 PNG outputs from localStorage so quota never overflows; keep code & text outputs.
    const compact = notebooks.slice(0, 20).map((nb) => ({
      ...nb,
      cells: nb.cells.map((c) => ({
        ...c,
        status: 'idle' as const,
        outputs: c.outputs.filter((o) => o.type !== 'image').slice(0, 8),
      })),
    }));
    localStorage.setItem(key, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadWorkspaceFiles(userId: string | undefined): WorkspaceFile[] {
  const key = `${FILES_KEY_PREFIX}${userId || 'guest'}`;
  const custom: WorkspaceFile[] = [];
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item.name === 'string' && typeof item.content === 'string') {
            custom.push({ name: item.name, content: item.content, size: item.content.length, builtIn: false });
          }
        }
      }
    }
  } catch {
    // Ignore
  }
  const names = new Set(custom.map((f) => f.name));
  return [...BUILTIN_DATASETS.filter((f) => !names.has(f.name)), ...custom];
}

export function saveCustomWorkspaceFiles(userId: string | undefined, files: WorkspaceFile[]): void {
  const key = `${FILES_KEY_PREFIX}${userId || 'guest'}`;
  try {
    const onlyCustom = files.filter((f) => !f.builtIn).slice(0, 20);
    localStorage.setItem(key, JSON.stringify(onlyCustom));
  } catch {
    // Ignore quota errors
  }
}

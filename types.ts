
export enum AppMode {
  IDLE = 'IDLE',
  ANALYZING = 'ANALYZING',
  SCRIPTING = 'SCRIPTING',
  RENDERING = 'RENDERING',
  FINISHED = 'FINISHED'
}

export enum WorkMode {
  A = 'LOGIC_INFERENCE',
  B = 'SCRIPT_DRIVEN'
}

export interface Shot {
  id: number;
  label: string;
  angle: string;
  description: string;
  prompt: string;
  imageUrl?: string;
  isGenerating?: boolean;
}

export interface AnalysisReport {
  aspectRatio: string;
  visualStyle: string;
  characterDescription: string;
  lighting: string;
}

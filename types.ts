export enum MessageRole {
  USER = 'user',
  MODEL = 'model',
}

export interface GroundingChunk {
  web?: {
    uri: string;
    title: string;
  };
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  text: string;
  image?: string; // Base64
  groundingSources?: GroundingChunk[];
  isSpeaking?: boolean;
}

export interface AudioConfig {
  sampleRate: number;
}

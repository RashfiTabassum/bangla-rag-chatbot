
export enum Topic {
  EDUCATION = 'শিক্ষা',
  HEALTH = 'স্বাস্থ্য',
  TRAVEL = 'ভ্রমণ',
  TECH = 'প্রযুক্তি',
  SPORTS = 'খেলাধুলা',
}

export enum Difficulty {
  EASY = 'সহজ',
  MEDIUM = 'মাঝারি',
  HARD = 'কঠিন',
}

export interface FAQEntry {
  id: string;
  topic: Topic;
  question: string;
  answer: string;
  difficulty: Difficulty;
  keywords: string[];
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  audioUrl?: string;
  thought?: string;
}

export interface AppState {
  currentTopic: Topic;
  messages: Message[];
  isLoading: boolean;
  isRecording: boolean;
}

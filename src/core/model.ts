export interface ModelRequest {
  role: 'reader' | 'operator' | 'drafter';
  system: string;
  user: string;
  maxTokens: number;
}

/** The only way any code here reaches a language model. */
export interface Model {
  complete(request: ModelRequest): Promise<string>;
}

/** Only what the tests use, so the app's types stay free of Node's. */
declare module 'node:sqlite' {
  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): { all(...values: (string | number)[]): Record<string, unknown>[]; get(...values: (string | number)[]): unknown };
  }
}

// Minimal Node declarations for the scripts (the repo does not install @types/node).
declare module 'node:fs' {
  export function writeFileSync(path: string, data: string): void;
  export function mkdirSync(path: string, options?: { recursive?: boolean }): void;
}
declare module 'node:url' {
  export function fileURLToPath(url: URL | string): string;
}
declare const process: { argv: string[]; exit(code?: number): never };
interface ImportMeta {
  url: string;
}

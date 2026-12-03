// Lo poco de Node que usan los tests (el proyecto no instala @types/node).
declare module 'node:fs' { export function readFileSync(path: string, enc: 'utf8'): string }
declare const process: { exit(code?: number): never; argv: string[] };

// The small part of pngjs that scripts/makeIcon.ts uses (pngjs ships no types).
declare module 'pngjs' {
  class PNG {
    constructor(options: { width: number; height: number });
    data: Buffer;
    static sync: { write(png: PNG): Buffer };
  }
  const pngjs: { PNG: typeof PNG };
  export default pngjs;
}

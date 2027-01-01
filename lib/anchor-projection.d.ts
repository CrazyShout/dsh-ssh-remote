import type { FsTarget } from '@deepseek-ai/dsh-fs';
export declare function withAnchorPaths<T>(run: () => Promise<T>): Promise<T>;
export declare function rememberAnchor(path: string, uri: string, result: Promise<FsTarget>): Promise<FsTarget>;
export declare function projectedPath(target: FsTarget): string | undefined;
//# sourceMappingURL=anchor-projection.d.ts.map
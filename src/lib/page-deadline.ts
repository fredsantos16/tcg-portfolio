/** Server pages must finish or fail; a hung query otherwise leaves `loading.tsx` on screen. */
export const PAGE_DATA_DEADLINE_MS = 8000;

export class PageDeadlineError extends Error {
  constructor(label: string) {
    super(`${label} timed out`);
    this.name = "PageDeadlineError";
  }
}

export function isPageDeadlineError(error: unknown): boolean {
  return error instanceof PageDeadlineError;
}

export async function withDeadline<T>(
  work: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(new PageDeadlineError(label));
        }, ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

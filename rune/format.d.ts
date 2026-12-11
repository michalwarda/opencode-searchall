// Types for format.js, for the editor and `tsc`. Rune never reads this file.

interface Failure {
    error: string;
    missing: boolean;
    offline: boolean;
    output?: undefined;
}

interface SearchAnswer {
    sessions: any[];
    total: number;
    status: { ready: boolean; syncing: boolean; messages: number; sessions: number; error?: string; progress?: { done: number; total: number } };
}

interface Clock {
    now: number;
    /** Seconds east of UTC at that moment. */
    offset(ms: number): number;
    date(ms: number, style: string): string;
    relativeDay(days: number): string | null | undefined;
}

declare const format: {
    shorten(directory: string | null | undefined): string;
    failure(response: unknown): Failure | null;
    unwrap(response: unknown): Failure | { output: SearchAnswer; error?: undefined };
    when(time: number, clock: Clock): string;
    step(selected: number, delta: number, count: number): number;
};

export = format;
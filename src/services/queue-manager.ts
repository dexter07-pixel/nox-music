import type { NoxTrack } from '../types/music.js';
import type { LoopMode } from '../config/constants.js';
import { MAX_HISTORY_SIZE } from '../config/constants.js';

export class QueueManager {
  private tracks: NoxTrack[] = [];
  private history: NoxTrack[] = [];
  private current: NoxTrack | null = null;
  private loopMode: LoopMode = 'off';
  private autoplay = false;
  private maxQueueSize: number;

  constructor(maxQueueSize = 500) {
    this.maxQueueSize = maxQueueSize;
  }

  get size(): number {
    return this.tracks.length;
  }

  get length(): number {
    return this.tracks.length;
  }

  get isEmpty(): boolean {
    return this.tracks.length === 0;
  }

  get upcoming(): readonly NoxTrack[] {
    return this.tracks;
  }

  get currentTrack(): NoxTrack | null {
    return this.current;
  }

  get historyTracks(): readonly NoxTrack[] {
    return this.history;
  }

  get loop(): LoopMode {
    return this.loopMode;
  }

  get isAutoplay(): boolean {
    return this.autoplay;
  }

  setLoopMode(mode: LoopMode): void {
    this.loopMode = mode;
  }

  setAutoplay(enabled: boolean): void {
    this.autoplay = enabled;
  }

  setMaxQueueSize(size: number): void {
    this.maxQueueSize = size;
  }

  /**
   * Add a track to the end of the queue.
   * Throws if queue is full.
   */
  add(track: NoxTrack): void {
    if (this.tracks.length >= this.maxQueueSize) {
      throw new Error(`Queue is full (max ${this.maxQueueSize} tracks)`);
    }
    this.tracks.push(track);
  }

  addMany(tracks: NoxTrack[]): number {
    const available = this.maxQueueSize - this.tracks.length;
    const toAdd = tracks.slice(0, available);
    this.tracks.push(...toAdd);
    return toAdd.length;
  }

  /**
   * Remove and return the next track.
   */
  shift(): NoxTrack | null {
    const track = this.tracks.shift();
    return track ?? null;
  }

  /**
   * Get the next track without removing it, considering loop modes.
   */
  peekNext(): NoxTrack | null {
    if (this.loopMode === 'track' && this.current) {
      return this.current;
    }
    return this.tracks[0] ?? null;
  }

  /**
   * Advance to the next track, handling loop modes and history.
   * Returns the track that should play next, or null if queue is empty.
   */
  advance(): NoxTrack | null {
    // Loop track: replay current without touching history
    if (this.loopMode === 'track' && this.current) {
      return this.current;
    }

    // Save current to history
    if (this.current) {
      this.pushHistory(this.current);
    }

    // Loop queue: recycle history when the queue runs dry
    if (this.loopMode === 'queue' && this.tracks.length === 0 && this.history.length > 0) {
      this.tracks = [...this.history];
      this.history = [];
    }

    const next = this.tracks.shift() ?? null;
    this.current = next;
    return next;
  }

  /**
   * Explicitly set the current track (e.g. after resolving).
   */
  setCurrent(track: NoxTrack | null): void {
    this.current = track;
  }

  /**
   * Push a track onto the history stack.
   */
  pushHistory(track: NoxTrack): void {
    this.history.push(track);
    if (this.history.length > MAX_HISTORY_SIZE) {
      this.history.shift();
    }
  }

  /**
   * Go back to the previous track. Returns null if no history.
   */
  previous(): NoxTrack | null {
    const prev = this.history.pop();
    if (!prev) return null;
    // Put the current back at the front of the queue
    if (this.current) {
      this.tracks.unshift(this.current);
    }
    this.current = prev;
    return prev;
  }

  /**
   * Remove a track by its 1-based position.
   */
  remove(position: number): NoxTrack | null {
    if (position < 1 || position > this.tracks.length) {
      return null;
    }
    const [removed] = this.tracks.splice(position - 1, 1);
    return removed ?? null;
  }

  /**
   * Move a track from one position to another (1-based).
   */
  move(from: number, to: number): boolean {
    if (from < 1 || from > this.tracks.length || to < 1 || to > this.tracks.length) {
      return false;
    }
    if (from === to) return true;
    const [track] = this.tracks.splice(from - 1, 1);
    if (!track) return false;
    this.tracks.splice(to - 1, 0, track);
    return true;
  }

  /**
   * Swap two tracks (1-based positions).
   */
  swap(first: number, second: number): boolean {
    if (
      first < 1 ||
      first > this.tracks.length ||
      second < 1 ||
      second > this.tracks.length ||
      first === second
    ) {
      return false;
    }
    const a = this.tracks[first - 1];
    const b = this.tracks[second - 1];
    if (!a || !b) return false;
    this.tracks[first - 1] = b;
    this.tracks[second - 1] = a;
    return true;
  }

  /**
   * Shuffle upcoming tracks using Fisher-Yates.
   */
  shuffle(): void {
    for (let i = this.tracks.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const a = this.tracks[i];
      const b = this.tracks[j];
      if (a && b) {
        this.tracks[i] = b;
        this.tracks[j] = a;
      }
    }
  }

  /**
   * Jump to a track by position (1-based), returning skipped tracks to history.
   */
  jump(position: number): NoxTrack | null {
    if (position < 1 || position > this.tracks.length) {
      return null;
    }
    if (this.current) {
      this.pushHistory(this.current);
    }
    const skipped = this.tracks.splice(0, position - 1);
    for (const t of skipped) {
      this.pushHistory(t);
    }
    const target = this.tracks.shift() ?? null;
    this.current = target;
    return target;
  }

  /**
   * Clear all upcoming tracks.
   */
  clear(): void {
    this.tracks = [];
  }

  /**
   * Reset everything including history.
   */
  reset(): void {
    this.tracks = [];
    this.history = [];
    this.current = null;
    this.loopMode = 'off';
    this.autoplay = false;
  }

  /**
   * Snapshot for persistence / recovery.
   */
  snapshot() {
    return {
      tracks: [...this.tracks],
      history: [...this.history],
      current: this.current,
      loopMode: this.loopMode,
      autoplay: this.autoplay,
    };
  }
}

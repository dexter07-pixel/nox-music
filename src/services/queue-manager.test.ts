import { describe, it, expect, beforeEach } from 'vitest';
import { QueueManager } from './queue-manager.js';
import type { NoxTrack } from '../types/music.js';

function track(id: string, duration = 180_000): NoxTrack {
  return {
    encoded: `encoded-${id}`,
    identifier: id,
    title: `Track ${id}`,
    author: 'Artist',
    duration,
    isStream: false,
    isSeekable: true,
    source: 'youtube',
  };
}

describe('QueueManager', () => {
  let queue: QueueManager;

  beforeEach(() => {
    queue = new QueueManager(10);
  });

  it('starts empty', () => {
    expect(queue.size).toBe(0);
    expect(queue.isEmpty).toBe(true);
    expect(queue.currentTrack).toBeNull();
  });

  it('adds tracks and reports size', () => {
    queue.add(track('a'));
    queue.add(track('b'));
    expect(queue.size).toBe(2);
    expect(queue.upcoming.map((t) => t.identifier)).toEqual(['a', 'b']);
  });

  it('enforces max queue size', () => {
    const small = new QueueManager(2);
    small.add(track('a'));
    small.add(track('b'));
    expect(() => small.add(track('c'))).toThrow(/full/i);
  });

  it('addMany respects remaining capacity', () => {
    const small = new QueueManager(3);
    const added = small.addMany([track('a'), track('b'), track('c'), track('d')]);
    expect(added).toBe(3);
    expect(small.size).toBe(3);
  });

  it('advances through the queue and records history', () => {
    queue.add(track('a'));
    queue.add(track('b'));

    expect(queue.advance()?.identifier).toBe('a');
    expect(queue.advance()?.identifier).toBe('b');
    expect(queue.advance()).toBeNull();
    expect(queue.historyTracks.map((t) => t.identifier)).toEqual(['a', 'b']);
  });

  it('repeats the current track in loop-track mode', () => {
    queue.add(track('a'));
    queue.setLoopMode('track');
    queue.advance();

    expect(queue.advance()?.identifier).toBe('a');
    expect(queue.advance()?.identifier).toBe('a');
    expect(queue.historyTracks).toHaveLength(0);
  });

  it('recycles history in loop-queue mode', () => {
    queue.add(track('a'));
    queue.add(track('b'));
    queue.setLoopMode('queue');

    expect(queue.advance()?.identifier).toBe('a');
    expect(queue.advance()?.identifier).toBe('b');
    expect(queue.advance()?.identifier).toBe('a');
  });

  it('goes back to the previous track', () => {
    queue.add(track('a'));
    queue.add(track('b'));
    queue.advance(); // a
    queue.advance(); // b

    const prev = queue.previous();
    expect(prev?.identifier).toBe('a');
    expect(queue.currentTrack?.identifier).toBe('a');
    expect(queue.upcoming[0]?.identifier).toBe('b');
  });

  it('returns null when no previous track exists', () => {
    expect(queue.previous()).toBeNull();
  });

  it('removes by 1-based position', () => {
    queue.add(track('a'));
    queue.add(track('b'));
    queue.add(track('c'));

    expect(queue.remove(2)?.identifier).toBe('b');
    expect(queue.upcoming.map((t) => t.identifier)).toEqual(['a', 'c']);
    expect(queue.remove(99)).toBeNull();
  });

  it('moves tracks between positions', () => {
    queue.add(track('a'));
    queue.add(track('b'));
    queue.add(track('c'));

    expect(queue.move(1, 3)).toBe(true);
    expect(queue.upcoming.map((t) => t.identifier)).toEqual(['b', 'c', 'a']);
    expect(queue.move(0, 1)).toBe(false);
  });

  it('swaps two tracks', () => {
    queue.add(track('a'));
    queue.add(track('b'));

    expect(queue.swap(1, 2)).toBe(true);
    expect(queue.upcoming.map((t) => t.identifier)).toEqual(['b', 'a']);
    expect(queue.swap(1, 1)).toBe(false);
  });

  it('jumps to a position and archives skipped tracks', () => {
    queue.add(track('a'));
    queue.add(track('b'));
    queue.add(track('c'));

    expect(queue.jump(3)?.identifier).toBe('c');
    expect(queue.historyTracks.map((t) => t.identifier)).toEqual(['a', 'b']);
    expect(queue.size).toBe(0);
  });

  it('clears upcoming tracks', () => {
    queue.add(track('a'));
    queue.add(track('b'));
    queue.clear();
    expect(queue.size).toBe(0);
  });

  it('resets all state', () => {
    queue.add(track('a'));
    queue.advance();
    queue.setLoopMode('queue');
    queue.setAutoplay(true);
    queue.reset();

    expect(queue.size).toBe(0);
    expect(queue.currentTrack).toBeNull();
    expect(queue.historyTracks).toHaveLength(0);
    expect(queue.loop).toBe('off');
    expect(queue.isAutoplay).toBe(false);
  });

  it('caps history at the maximum size', () => {
    for (let i = 0; i < 150; i++) {
      queue.add(track(`t${i}`));
      queue.advance();
    }
    expect(queue.historyTracks.length).toBeLessThanOrEqual(100);
  });

  it('shuffles without losing tracks', () => {
    const big = new QueueManager(50);
    for (let i = 0; i < 20; i++) big.add(track(`t${i}`));
    const before = [...big.upcoming].map((t) => t.identifier).sort();
    big.shuffle();
    const after = [...big.upcoming].map((t) => t.identifier).sort();
    expect(after).toEqual(before);
  });
});

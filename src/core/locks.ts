import type { LockDef } from './types';

/** 檢查玩家輸入是否正確 */
export function checkAnswer(lock: LockDef, input: string): boolean {
  switch (lock.type) {
    case 'number':
      return input.trim() === lock.answer;
  }
}

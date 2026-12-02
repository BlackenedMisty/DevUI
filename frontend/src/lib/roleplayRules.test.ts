import { describe, expect, it } from 'vitest';
import { composeRoleplayPrompt, forSpeech, normalizeEmotions, speechText, wordLimitInstruction } from './roleplayRules';
import type { RoleplayCharacter } from './types';

const character: RoleplayCharacter = {
  id: 'nova',
  name: 'Nova',
  role: 'companion',
  personality: 'Warm and curious.',
  systemPrompt: 'You are Nova.',
  model: 'qwen3.5:4b',
  lane: 'docker-gpu',
  color: '#60a5fa',
  minWords: 40,
  maxWords: 90,
  turns: 2,
};

describe('roleplay rules', () => {
  it('bounds word instructions in both directions', () => {
    expect(wordLimitInstruction(40, 90)).toBe('Write between 40 and 90 words.');
    expect(wordLimitInstruction(40, null)).toBe('Write at least 40 words.');
    expect(wordLimitInstruction(null, 90)).toBe('Write at most 90 words.');
  });

  it('speaks emoji names and caps speech at max words', () => {
    expect(forSpeech('I ❤️ 🔥')).toBe('I red heart fire');
    const text = speechText('one two three four five', 3);
    expect(text).toBe('one two three …');
  });

  it('keeps fixed boundaries before the editable profile', () => {
    const prompt = composeRoleplayPrompt(character, []);
    expect(prompt.startsWith('RULE: Every character in this story is an adult.')).toBe(true);
    expect(prompt).toContain('PERSONALITY: Warm and curious.');
    expect(prompt).toContain('ROSTER: Nova (@Nova).');
    expect(prompt).toContain('Write between 40 and 90 words.');
  });

  it('includes the full roster and excludes absent characters', () => {
    const other: RoleplayCharacter = { ...character, id: 'rex', name: 'Rex', role: 'rival' };
    const prompt = composeRoleplayPrompt(character, [character, other]);
    expect(prompt).toContain('ROSTER: Nova (@Nova), Rex (@Rex).');
    expect(prompt).toContain('ROSTER ROLES: Nova (companion), Rex (rival).');
  });

  it('keeps eight emotions, selectable and bounded', () => {
    const emotions = normalizeEmotions([{ id: 'jealousy', enabled: true, intensity: 140 }]);
    expect(emotions).toHaveLength(8);
    expect(emotions.find(item => item.id === 'affection')?.enabled).toBe(true);
    expect(emotions.find(item => item.id === 'jealousy')).toMatchObject({ enabled: true, intensity: 100 });
  });
});

import { describe, expect, it } from 'vitest';
import { parseVoiceCommand } from './voiceCommands';

describe('local voice command parser', () => {
  it('maps natural navigation requests to allowlisted paths', () => {
    expect(parseVoiceCommand('Please take me to the dashboard').type).toBe('navigate');
    expect(parseVoiceCommand('open document review')).toMatchObject({ type: 'navigate', destination: { path: '/dashboard/review' } });
    expect(parseVoiceCommand('show me the action plan')).toMatchObject({ type: 'navigate', destination: { path: '/dashboard/action-plan' } });
    expect(parseVoiceCommand('go to legal support')).toMatchObject({ type: 'navigate', destination: { path: '/dashboard/legal-support' } });
    expect(parseVoiceCommand('open my private cases')).toMatchObject({ type: 'navigate', destination: { path: '/cases' } });
    expect(parseVoiceCommand('take me to sign in')).toMatchObject({ type: 'navigate', destination: { path: '/account' } });
    expect(parseVoiceCommand('go to the landing page')).toMatchObject({ type: 'navigate', destination: { path: '/' } });
  });

  it('supports reading, explanation, scrolling, highlight and back', () => {
    expect(parseVoiceCommand('read this page to me')).toEqual({ type: 'read-page' });
    expect(parseVoiceCommand('explain this page')).toEqual({ type: 'explain-page' });
    expect(parseVoiceCommand('Where am I?')).toEqual({ type: 'explain-page' });
    expect(parseVoiceCommand('scroll down')).toEqual({ type: 'scroll', direction: 'down' });
    expect(parseVoiceCommand('go up the page')).toEqual({ type: 'scroll', direction: 'up' });
    expect(parseVoiceCommand('highlight the fields')).toEqual({ type: 'highlight', target: 'fields' });
    expect(parseVoiceCommand('show me the buttons')).toEqual({ type: 'highlight', target: 'buttons' });
    expect(parseVoiceCommand('go back')).toEqual({ type: 'back' });
  });

  it('switches guidance modes and controls speech without executing a sensitive action', () => {
    expect(parseVoiceCommand('guide me step by step')).toEqual({ type: 'guidance', mode: 'guided' });
    expect(parseVoiceCommand('on demand mode')).toEqual({ type: 'guidance', mode: 'independent' });
    expect(parseVoiceCommand('pause')).toEqual({ type: 'speech', command: 'pause' });
    expect(parseVoiceCommand('say that again')).toEqual({ type: 'speech', command: 'repeat' });
    expect(parseVoiceCommand('stop listening')).toEqual({ type: 'stop-listening' });
    expect(parseVoiceCommand('what can I say?')).toEqual({ type: 'help' });
  });

  it('refuses deletion, submission, payments, passwords and invented legal definitions', () => {
    for (const phrase of [
      'delete my case',
      'submit the form',
      'send this',
      'pay for this',
      'enter my password',
      'what does expungement mean?',
    ]) {
      const command = parseVoiceCommand(phrase);
      expect(command.type).toBe('unsupported');
      if (command.type === 'unsupported') {
        expect(command.message).toMatch(/cannot|will not|not invent/i);
      }
    }
  });

  it('returns a safe recovery message for an unknown command', () => {
    const command = parseVoiceCommand('make me a sandwich');
    expect(command.type).toBe('unsupported');
    if (command.type === 'unsupported') expect(command.message).toMatch(/did not recognize/i);
  });
});

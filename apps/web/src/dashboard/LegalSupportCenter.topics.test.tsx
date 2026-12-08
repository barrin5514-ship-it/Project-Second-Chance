/** Package B (owner approved 2026-12-07): referrals by topic, without having to ask in the right words. */
import { act, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { REFERRAL_TOPICS, TOPIC_COPY, referralPagesFor } from '../legal/topicReferrals';
import LegalSupportCenter from './LegalSupportCenter';

beforeEach(() => {
  resetLanguageForTests();
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 401 }));
});

const topics = (name: string) => screen.getByRole('region', { name });

describe('help by topic', () => {
  it('lists every topic with its honest note and official pages', () => {
    render(<LegalSupportCenter />);
    const region = topics('Help by topic');

    const groups = region.querySelectorAll('details');
    expect(groups).toHaveLength(REFERRAL_TOPICS.length);
    REFERRAL_TOPICS.forEach((topic, index) => {
      const group = groups[index]!;
      expect(group.querySelector('summary')).toHaveTextContent(TOPIC_COPY.en[topic].label);
      expect(group).toHaveTextContent(TOPIC_COPY.en[topic].note);
      const links = [...group.querySelectorAll('a')].map((link) => link.getAttribute('href'));
      for (const page of referralPagesFor(topic)) expect(links, topic).toContain(page.en.url);
      // Legal aid is offered on every topic.
      expect(links, topic).toContain('https://www.lawhelp.org/');
    });
  });

  it('says the same in Spanish and marks English pages', () => {
    render(<LegalSupportCenter />);
    act(() => setLanguage('es'));
    const region = topics('Ayuda por tema');

    expect(within(region).getByText(TOPIC_COPY.es.divorce.label)).toBeInTheDocument();
    expect(region).toHaveTextContent('Todavía no puedo explicar esto.');
    expect(region).toHaveTextContent('Página en inglés.');
  });
});

describe('child support detail', () => {
  it('sits inside the child support topic and nowhere else', () => {
    render(<LegalSupportCenter />);
    const groups = [...topics('Help by topic').querySelectorAll('details')];

    const withNotes = groups.filter((group) => group.textContent?.includes('What the official pages say'));
    expect(withNotes).toHaveLength(1);
    expect(withNotes[0]!.querySelector('summary')).toHaveTextContent('Child support');
  });
});

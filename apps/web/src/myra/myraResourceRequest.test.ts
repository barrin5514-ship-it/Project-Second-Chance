/** Owner refinement 6 (2026-12-07): legal support inside Myra's conversations. */
import { describe, expect, it } from 'vitest';
import { detectResourceRequest, detectResourceTopics, mentionsHome } from './myraResourceRequest';

describe('asking Myra for help from people', () => {
  it.each([
    ['I need a lawyer', 'legal-help'],
    ['Where can I get free legal help?', 'legal-help'],
    ['Can you recommend legal aid?', 'legal-help'],
    ['Myra, how do I find an attorney I can afford?', 'legal-help'],
    ['I can’t afford a lawyer', 'legal-help'],
    ['Is there someone who can help me with my background check?', 'records'],
    ['Where can I get help clearing my record?', 'records'],
    ['Show me official court websites', 'court'],
    ['Where is the official court help?', 'court'],
    ['Necesito un abogado', 'legal-help'],
    ['¿Dónde consigo ayuda legal gratuita?', 'legal-help'],
    ['No puedo pagar un abogado', 'legal-help'],
    ['¿Quién me puede ayudar con mis antecedentes?', 'records'],
    ['Muéstreme los sitios oficiales del tribunal', 'court'],
  ])('offers resources for "%s"', (said, topic) => {
    expect(detectResourceRequest(said)).toBe(topic);
  });

  it.each([
    'I do not need a lawyer',
    'I spoke with a lawyer',
    'I went to court',
    'What does this notice mean?',
    'Open legal support',
    'No necesito un abogado',
    'Hablé con un abogado',
    'The letter mentions a lawyer',
  ])('stays out of "%s"', (said) => {
    expect(detectResourceRequest(said)).toBeNull();
  });
});

/** Package B (owner approved 2026-12-07): referrals for the requested legal topics and the gaps. */
describe('asking about a legal topic', () => {
  it.each([
    ['I need help with child support', 'child-support'],
    ['I am behind on my child support', 'child-support'],
    ['How do I get custody of my daughter?', 'custody'],
    ['I want visitation with my kids', 'custody'],
    ['My son was arrested, where is juvenile court help?', 'juvenile'],
    ['I have a question about my juvenile record', 'juvenile'],
    ['How do I get a protective order?', 'protective-orders'],
    ['I need a restraining order', 'protective-orders'],
    ['How do I become a guardian for my grandson?', 'guardianship'],
    ['I want a divorce', 'divorce'],
    ['How do I file for legal separation?', 'divorce'],
    ['My wages are being garnished', 'debt'],
    ['A debt collector keeps calling me', 'debt'],
    ['I have a disability and need an accommodation', 'disability'],
    ['I got an eviction notice from my landlord', 'housing'],
    ['I was served with a summons', 'court-papers'],
    ['Someone is suing me and I got served papers', 'court-papers'],
    ['I think there is a warrant out for me', 'criminal'],
    ['My license is suspended because of fines', 'criminal'],
    ['I need help with immigration', 'immigration'],
    ['How do I apply for public benefits?', 'other'],
    ['I have a legal problem and do not know where to start', 'other'],
    ['I need a lawyer for my divorce', 'divorce'],
    ['Necesito ayuda con la manutención de mis hijos', 'child-support'],
    ['¿Cómo pido la custodia de mi hija?', 'custody'],
    ['Mi hijo fue arrestado, ¿dónde está el tribunal de menores?', 'juvenile'],
    ['Necesito una orden de protección', 'protective-orders'],
    ['¿Cómo pido la tutela de mi nieto?', 'guardianship'],
    ['Quiero el divorcio', 'divorce'],
    ['Me están embargando el sueldo', 'debt'],
    ['Tengo una discapacidad y necesito ayuda', 'disability'],
    ['Recibí un aviso de desalojo', 'housing'],
    ['Me demandaron y recibí una citación judicial', 'court-papers'],
    ['Creo que tengo una orden de arresto', 'criminal'],
    ['Necesito ayuda con inmigración', 'immigration'],
    ['¿Cómo pido cupones de alimentos?', 'other'],
  ])('offers referrals for "%s"', (said, topic) => {
    expect(detectResourceRequest(said)).toBe(topic);
  });

  it.each([
    'My employer gave me a separation notice',
    'What does this court notice mean?',
    'The letter mentions child support',
    'I do not want a divorce',
    'What is on my action plan?',
    'Open court records',
    '¿Qué dice mi aviso del tribunal?',
  ])('stays out of "%s"', (said) => {
    expect(detectResourceRequest(said)).toBeNull();
  });
});

/**
 * Owner decision of 2026-12-08: no guessing what "custody" means. Any custody
 * wording shows the custody pages, whose heading says they are about children and
 * what to do if someone is being held.
 */
describe('custody wording of any kind', () => {
  it.each([
    'The police have custody of my son. I need help',
    'The police have my son in their custody. Can you help?',
    'La policía tiene la custodia de mi hijo, necesito ayuda',
    'Mi hijo está bajo custodia de los agentes de inmigración, necesito un abogado',
    'I need help with custody because my ex is in jail',
    'I need help with custody. My ex is a police officer',
    'Necesito ayuda con la custodia porque mi ex está en la cárcel',
    'Necesito ayuda con la custodia. Mi ex es policía',
    'My children are under the custody of the state, how can I get them back',
    'My kids were taken into custody by the state, how do I get them back',
    'Mis hijos estan bajo custodia estatal, necesito ayuda para recuperarlos',
    'I am in police custody and need a lawyer',
    'Estoy en custodia policial y necesito ayuda',
    'I need help with immigration detention and custody',
    'I was taken into custody last year',
  ])('shows the labelled custody pages for "%s"', (said) => {
    expect(detectResourceRequest(said)).toBe('custody');
  });
});

/** Review findings of 2026-12-08, corrections approved by the owner. */
describe('short and plain requests', () => {
  it.each([
    ['Can you help with custody?', 'custody'],
    ['Custody help please', 'custody'],
    ['¿Puede ayudarme con la custodia?', 'custody'],
    ['Ayuda con custodia por favor', 'custody'],
    ['Mi ex no me deja ver a mi hija', 'custody'],
    ['Mi ex no me deja ver a mi hijo', 'custody'],
    ['I am facing criminal charges and need help', 'criminal'],
    ['I was charged with a crime and need help', 'criminal'],
    ['Me acusaron de un delito y necesito ayuda', 'criminal'],
    ['Tengo cargos penales, ¿qué hago? Necesito ayuda', 'criminal'],
    ['I need help with housing', 'housing'],
    ['Necesito ayuda con la vivienda', 'housing'],
  ])('%s', (words, topic) => {
    expect(detectResourceRequest(words)).toBe(topic);
  });

  it.each([
    'I am in danger and need help with housing',
    'Estoy en peligro y necesito ayuda con la vivienda',
  ])('knows "%s" is also about a home', (words) => {
    expect(mentionsHome(words)).toBe(true);
  });
});

describe('custody asked for alongside something else', () => {
  it.each([
    ['I need help with child support and custody', ['child-support', 'custody']],
    ['Necesito manutención y custodia de mis hijos', ['child-support', 'custody']],
    ['My son was arrested and I need custody of his baby', ['juvenile', 'custody']],
    ['I need a protective order and custody of my kids', ['protective-orders', 'custody']],
    ['I need help with custody', ['custody']],
    ['I need help with child support', ['child-support']],
    ['What does this notice mean?', []],
  ])('%s', (words, topics) => {
    expect(detectResourceTopics(words)).toEqual(topics);
  });
});

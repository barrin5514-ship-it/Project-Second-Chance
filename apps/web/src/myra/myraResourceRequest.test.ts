/** Owner refinement 6 (2026-12-07): legal support inside Myra's conversations. */
import { describe, expect, it } from 'vitest';
import { detectResourceRequest } from './myraResourceRequest';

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
    'I was taken into custody last year',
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

/** "Custody" by police or immigration is not custody of a child. */
describe('custody by police or immigration', () => {
  it.each([
    ['Estoy en custodia policial y necesito ayuda', null],
    ['Estoy bajo custodia policial, necesito un abogado', 'legal-help'],
    ['Mi hermano está bajo custodia, necesito un abogado', 'legal-help'],
    ['Necesito ayuda, mi esposo está en custodia de inmigración', 'immigration'],
    ['I am under police custody and I need help', null],
    ['I am in immigration custody and I need help', 'immigration'],
    ['My brother is in ICE custody, where can I find a lawyer', 'legal-help'],
    ['I need help with immigration detention and custody', 'immigration'],
    ['Necesito ayuda con la detención de inmigración y la custodia', 'immigration'],
  ])('reads "%s" as %s', (said, topic) => {
    expect(detectResourceRequest(said)).toBe(topic);
  });

  it.each([
    'I need help with custody of my kids',
    'Necesito ayuda con la custodia de mis hijos',
    'My kids are in state custody, how can I get them back',
    'Mis hijos están en custodia del estado, necesito ayuda',
    'I was detained last year and I want custody of my daughter',
    'I am an immigrant and I need help with child custody',
  ])('still offers family custody help for "%s"', (said) => {
    expect(detectResourceRequest(said)).toBe('custody');
  });
});

/** Second review: wording where an authority holds someone, and wording about one's children. */
describe('who has custody', () => {
  it.each([
    'I need help, the police have custody of me',
    'Necesito ayuda, la policia me tiene en su custodia',
    'Necesito ayuda, estoy bajo custodia de las autoridades de inmigracion',
    'I am in the custody of the sheriff and I need a lawyer',
    'Immigration is holding me in their custody, I need help',
    'Estoy en custodia del sheriff, necesito un abogado',
    'I was released from police custody and I need a lawyer',
    'The jail has me in custody and I need help',
    'My son is in police custody, I need help',
    'My son is in the custody of the police, what do I do, I need help',
    'Mi hijo está en custodia policial, necesito ayuda',
    'Mi hija está bajo la custodia de la policía, necesito ayuda',
  ])('is not family custody: "%s"', (said) => {
    expect(detectResourceRequest(said)).not.toBe('custody');
  });

  it.each([
    'My children are under the custody of the state, how can I get them back',
    'Mis hijos estan bajo custodia estatal, necesito ayuda para recuperarlos',
    'My kids are in the custody of the state and I need help',
    'My kids are in custody of the state and I need help',
    'How do I get joint custody? My ex is a police officer',
    'My ex went to jail and I want custody of our son',
    'Mi ex está en la cárcel y quiero la custodia de mis hijos',
    'I need a custody agreement because the police were involved',
    'I want custody of my daughter while her father is in custody',
    'How do I get custody of my grandson',
    'Immigration took my husband and I need custody papers for our baby',
    'Necesito la custodia compartida, mi pareja es policía',
  ])('is family custody: "%s"', (said) => {
    expect(detectResourceRequest(said)).toBe('custody');
  });
});

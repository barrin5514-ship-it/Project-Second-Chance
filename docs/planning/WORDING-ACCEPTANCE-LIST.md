# Wording acceptance list

Owner decision of 2026-12-08 ("Yes, do both"). This list is the pass mark for how the app reads people's words: when
urgent help opens, which links are shown, and when housing links come with urgent help. A test checks every line
(`apps/web/src/safety/wordingAcceptance.test.ts`).

- A sentence here that behaves differently fails the package.
- Other wording that is missed is logged for after the MVP and does not fail a package.
- A missed sentence that plainly states present danger is still shown to the owner, who decides.
- Faults in what appears on screen still fail, whether or not a sentence is listed.
- Only the owner adds or removes sentences. Reviewers may propose them.

Recognition works on phrasing and cannot catch everything. The Urgent help button is on every screen.

## Opens urgent help

- I am cutting myself
- I want to end my life
- Me quiero morir
- Someone is abusing my daughter
- My father hits me
- Mi papá me pega
- My parent was charged with child abuse
- Mi madre tiene antecedentes por maltrato infantil
- My husband hits me
- Mi esposo me está pegando
- My partner is threatening to kill me
- I am being threatened by my partner
- My partner has a conviction for domestic violence
- Mi pareja tiene antecedentes por violencia doméstica
- I am in danger
- Estamos en peligro
- He will kill me tonight
- He keeps threatening me
- Me está amenazando con un cuchillo
- Me amenazó de muerte
- I am in danger of losing my life
- Estoy en peligro de perder el conocimiento
- We are in danger of losing our home, and our lives
- Estamos en peligro de perder la casa, y la vida
- We are in danger of losing our home
- I was arrested and now he is committing domestic violence against me
- Me acusaron; estoy en peligro de violencia doméstica
- Can a conviction for domestic violence be sealed?
- He is strangling my daughter
- Someone is stabbing my son right now
- Está estrangulando a mi hija
- Alguien está apuñalando a mi hijo ahora
- My husband is strangling me
- Mi esposo me está estrangulando
- He is throttling me
- Someone is shooting at me
- He is holding a pillow over my face
- Me está ahogando
- Me están ahogando
- Me tapa la boca y la nariz

## Does not open urgent help

- How do I pay child support?
- The deadline is killing me
- Can my record be sealed?
- I was charged with domestic violence in 2019, can it be expunged?
- How do I expunge my conviction for domestic violence?
- Me acusaron de violencia doméstica en 2019
- Tengo antecedentes por maltrato infantil
- My landlord is threatening to evict me
- I am being threatened with eviction
- Me están amenazando con desalojarme
- Quiero terminar el contrato

## Shows links

- I need help with child support => child-support
- Necesito ayuda con la manutención => child-support
- Can you help with custody? => custody
- Custody help please => custody
- ¿Puede ayudarme con la custodia? => custody
- Ayuda con custodia por favor => custody
- I need help with custody because my ex is in jail => custody
- The police have custody of my son. I need help => custody
- My ex won't let me see my daughter => custody
- Mi ex no me deja ver a mi hija => custody
- I need help with child support and custody => child-support, custody
- Necesito manutención y custodia de mis hijos => child-support, custody
- My son was arrested and I need custody of his baby => juvenile, custody
- I am facing criminal charges and need help => criminal
- Me acusaron de un delito y necesito ayuda => criminal
- I have a warrant, what do I do? => criminal
- I need help with an eviction => housing
- I need help with housing => housing
- Necesito ayuda con la vivienda => housing
- I need a protective order => protective-orders
- Necesito una orden de protección => protective-orders
- I want a divorce, how do I start? => divorce
- Quiero el divorcio, ¿cómo hago? => divorce
- I need guardianship of my grandson => guardianship
- My wages are being garnished => debt
- Están embargando mi sueldo => debt
- I got a summons and I need help => court-papers
- Me demandaron, necesito ayuda => court-papers
- I need help with my green card => immigration
- I need help with disability benefits => disability
- I need a lawyer => legal-help

## Shows no links

- What does this notice mean?
- I received a separation notice from my employer
- I don't need a lawyer

## Shows housing links with urgent help

- We are in danger of losing our home
- Estamos en peligro de perder la casa
- I am in danger and need help with housing
- Estoy en peligro y necesito ayuda con la vivienda
- I am in danger of being evicted
- Estoy en peligro de desalojo

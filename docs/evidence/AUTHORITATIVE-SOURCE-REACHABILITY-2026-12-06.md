# Authoritative source reachability audit — 2026-12-06 (overnight)

Scope: the six official sources already in the approved authoritative catalog. This is a **reachability and identity
check only**. It adds no resources, changes no summaries and makes no new legal claim.

## Method

A plain HTTPS `GET` with redirects (maximum 5) and a 20-second timeout was issued to each catalog URL. The HTTP status
and the document title were recorded. No content was copied into the repository beyond the titles below.

## Results

| Catalog source | URL | Status | Document title |
| --- | --- | --- | --- |
| Georgia Department of Labor | `https://dol.georgia.gov/` | 200 | Georgia Department of Labor |
| Georgia Courts | `https://georgiacourts.gov/` | 200 | Georgia Courts — Home |
| Nebraska Judicial Branch | `https://supremecourt.nebraska.gov/` | 200 | Nebraska Judicial Branch |
| Georgia Department of Community Supervision | `https://dcs.georgia.gov/` | 200 | Department of Community Supervision |
| HUD rental assistance | `https://www.hud.gov/topics/rental_assistance` | 200 | Rental Assistance — HUD.gov |
| Georgia Department of Community Affairs | `https://dca.ga.gov/` | 200 | Georgia Department of Community Affairs |

## What this supports

- Every catalog entry points at a live https page whose title matches the authority recorded for it.
- The catalog's startup guard continues to reject placeholder or non-https URLs.

## What this does not support

- It does **not** verify the legal accuracy, completeness or currentness of each page's content.
- It does **not** verify eligibility rules, telephone numbers, office coverage or Spanish-language availability.
- A 200 today is not a guarantee for Demo Day; a later check is still required before any live demonstration claim.
- No new capability (public-defender directory, county matrix, fines/fees programmes, records retrieval detail) is
  authorized or added by this audit.

## Decision recorded

No catalog change was made. Any expansion requires the owner-approved source allowlist that is still pending; adding
unverified offices or contact details would violate the no-fabrication rule.

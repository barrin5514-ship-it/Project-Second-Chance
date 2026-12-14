# History sanitization: old-to-new commit map (December 13, 2026)

This map records an owner decision (CD-14 / NR-4, December 13, 2026). The repository stays public. Seven historical documents contained absolute local Windows paths, so history was rewritten in a separate repository with `git filter-repo --replace-text` (rules: `<drive>:\\Users\\Public` → `%PUBLIC%`, `<drive>:\\Users\\<name>` → `%USERPROFILE%`, any other `<drive>:\\Users\\` → `%USERS%/`; commit messages likewise).

- **Unchanged:** commits before the first affected document (December 2), including the already-published `868bbb0` (main) and `c399ab6`.
- **Changed:** every later commit received a new hash. Tree contents differ **only** by those path replacements.
- **Originals:** preserved locally, unpublished (the central repository, the builder clones and the consolidation inventory).
- **Evidence:** documents written before this rewrite cite the **old** hashes; use this table to find each commit's published equivalent. Historical evidence text is not edited (evidence integrity).

| Old commit | Published commit | Date | Subject |
|---|---|---|---|
| `01cfb8ab3989` | `d3ddef0d2b42` | 2026-12-02 | docs(myra): redact local browser-cache path from OD27 evidence |
| `4b71e6171b4b` | `fc9bfe2708ff` | 2026-12-02 | docs(myra): record independent C1 PASS |
| `8529dd1164d7` | `a85c3c362241` | 2026-12-02 | docs(myra): record independent Chromium+Firefox probe PASS after verifier flags |
| `a008952e15d6` | `9119ccf02021` | 2026-12-02 | docs(myra): record independent full server PASS and OD27 conditions satisfied |
| `ac6151b7b94f` | `4304369a3c24` | 2026-12-02 | fix(myra): block sends while consent revalidation is pending |
| `b0ed79328165` | `e89d6632d7bb` | 2026-12-02 | docs(myra): record actual fresh Codex full-regression BLOCKED results |
| `bda8d1a74e9b` | `074128107e28` | 2026-12-02 | docs(myra): record full-regression findings, F1-F5 fixes and Claude approval |
| `c2fef8bd06e3` | `38a536cdcdf2` | 2026-12-02 | docs(myra): record independent dashboard harness and browser probe PASS |
| `dddbadcefe72` | `c2060b2e02de` | 2026-12-02 | test(myra): strengthen C1 draft/transcript clearing coverage |
| `08ceacefa641` | `2c4ecd647975` | 2026-12-03 | docs(evidence): record verifier findings and correction checkpoint |
| `0bf618af29d3` | `1711fbf3ec37` | 2026-12-03 | test(ui): cover session-change draft, topic and late-reply clearing |
| `1bc6d8926c6c` | `0675953c038c` | 2026-12-03 | feat(ui): refresh classroom dashboard and add sitewide simulated Myra |
| `1c60eac85043` | `298a180de852` | 2026-12-03 | docs(classroom): record independent PASS for final demo UI checkpoint |
| `1f6018dd6396` | `8fd596a2b02a` | 2026-12-03 | docs(feedback): record final demo environment and mobile dock observation |
| `28a6a8e05811` | `347cdc6c9e40` | 2026-12-03 | docs(walkthrough): record verified frozen fallback readiness |
| `3c03e3d64205` | `409402e5b1e6` | 2026-12-03 | docs(presentation): record silent two-minute screen-capture draft |
| `444d5b9ffd79` | `a111add2c268` | 2026-12-03 | fix(ui): clear Myra state on session changes and fit the mobile dock |
| `46c6990d7cc3` | `dc6d743a3768` | 2026-12-03 | test(ui): spawn Vite directly for deterministic Playwright teardown |
| `647b22d64034` | `87fccfa200fc` | 2026-12-03 | docs(classroom): add owner walkthrough and startup guide |
| `6b3afc05e023` | `b16b1ccfb18a` | 2026-12-03 | fix(myra): single-line conversation input and non-conflicting consent copy |
| `70f286514875` | `046eeabd255b` | 2026-12-03 | test(ui): allow externally managed Vite for sandboxed browser verification |
| `75ffcbd6abba` | `90093da72ebe` | 2026-12-03 | docs(evidence): verify frozen fallback startup and dashboard |
| `837cb1a3f933` | `84fe6ed49d6a` | 2026-12-03 | docs(presentation): add final demo integration slide and script note |
| `8661ec97f8a7` | `6ff5db2e8f29` | 2026-12-03 | docs(classroom): add owner feedback log awaiting evaluation |
| `89971ca352c8` | `a0ce30c7243c` | 2026-12-03 | ﻿docs(presentation): record draft silent storyboard video and limitations |
| `8c6c8c7417cc` | `96abd665d680` | 2026-12-03 | docs(classroom): redact worktree path in rehearsal evidence |
| `a267c38bfa6a` | `7b18576ef096` | 2026-12-03 | docs(classroom): record controlled accepted-baseline rehearsal |
| `accb67121dac` | `b29ceed9e5f9` | 2026-12-03 | docs(evidence): record final demo UI integration checkpoint |
| `ae03f0aa6d25` | `b7a6515a2234` | 2026-12-03 | test(myra): add mocked browser smoke for simulated conversation preview |
| `c755f3e05e31` | `b2098f1ea733` | 2026-12-03 | fix(myra): style the safe-fallback badge on /myra |
| `c9ba9f5c3394` | `487537448d66` | 2026-12-03 | docs(evidence): record Codex and Claude PASS at 1711fbf |
| `cf0699815d7b` | `f885a8e4c4a0` | 2026-12-03 | ﻿docs(registers): record OD-57 conditional technical acceptance and owner walkthrough |
| `e9c45ec9ccbf` | `d422ba71dcc7` | 2026-12-03 | ﻿docs(registers): record controlled accepted-baseline rehearsal (builder-executed) |
| `eac75971efd8` | `8a46e5bf6bde` | 2026-12-03 | docs(presentation): add 5-6 minute classroom MVP slide deck |
| `f342ff85581c` | `e1e9cf021964` | 2026-12-03 | ﻿docs(registers): record owner hands-on evaluation environment |
| `f503c7c33eb1` | `cf639bc086e2` | 2026-12-03 | ﻿docs(presentation): link classroom MVP slide deck from script, runbook and tracker |
| `feb6a5d38daa` | `70f18a7a42b0` | 2026-12-03 | feat(myra): add simulated multi-turn conversation preview to /myra |
| `ff10d5e1df5c` | `e48d552fd819` | 2026-12-03 | docs(classroom): add final demo integration walkthrough and acceptance addenda |
| `02ff0d89539c` | `26f55d82f1b6` | 2026-12-04 | fix(a11y): make skip targets bypass header navigation |
| `03e192128aca` | `31ed38cb6dbf` | 2026-12-04 | docs(presentation): reflect focused independent Anam verification |
| `041b5ad8c7fb` | `5e2a81d8cec0` | 2026-12-04 | fix(web): remove stale landing assertion and focus tour completion |
| `045a7d12beb6` | `f1666f7cb2b5` | 2026-12-04 | docs(landing): record clean reference-match verification |
| `05549b437907` | `fc624f29add1` | 2026-12-04 | docs(owner): add consolidated acceptance package |
| `06cd74a1a3de` | `22b9ec504fcd` | 2026-12-04 | docs: reconcile EXP-05, Anam tools and browser verification options |
| `09a9c8d586af` | `4600da3a876a` | 2026-12-04 | docs(evidence): final Myra persona and consent verification |
| `0b88fa85b5e1` | `12aefcc6c68d` | 2026-12-04 | docs(landing): record final independent PASS and suite counts |
| `0be6291504aa` | `e4385b428dff` | 2026-12-04 | docs(assisted-entry): record clean guided-entry verification |
| `0cd1162fa176` | `9b0657de6831` | 2026-12-04 | feat(web): require Anam consent and end live Myra on session change |
| `0d4224fa8b20` | `9fbea58b9dbc` | 2026-12-04 | docs(evidence): record verified app-wide guidance |
| `0ead741281ef` | `a55bee2f76a5` | 2026-12-04 | docs(design): refresh landing screenshots and findings |
| `0f58ee1dc13f` | `7cf7d5391437` | 2026-12-04 | docs(a11y): record skip-target independent PASS |
| `149f488a64b9` | `cef2df74d559` | 2026-12-04 | docs(action-plan): record read-aloud and counts |
| `1520d9820113` | `aeab36cc58a5` | 2026-12-04 | docs(a11y): record clean reduced-motion verification |
| `15ae57a2369b` | `e6b59b232ce2` | 2026-12-04 | docs(demo): add silent captioned two-minute walkthrough draft |
| `1634a832a863` | `9c525f590994` | 2026-12-04 | docs(presentation): update master deck with app-wide guidance and results |
| `17e94e7d2d11` | `936f3db87e62` | 2026-12-04 | docs(assisted-entry): record clean verification and native flake |
| `18d1beb98a48` | `28719e7a99ca` | 2026-12-04 | docs(presentation): update final unit test count |
| `192f6a658def` | `a8fd17913fd9` | 2026-12-04 | docs(landing): record hover fix and independent PASS |
| `1bab2ea330c3` | `2b92fbc3cf4c` | 2026-12-04 | docs: record assisted expansion and required owner actions |
| `1cc642f03b27` | `f46914120c26` | 2026-12-04 | test(a11y): verify account and legal skip links |
| `1d1abad74c08` | `94871ccc20dd` | 2026-12-04 | fix(api): cover full Anam token validity in attempt ownership |
| `1e65c582ffd7` | `02ba13a9631a` | 2026-12-04 | docs(presentation): refresh landing slide with authentic Myra video |
| `1f484c1b1204` | `5f46f3d097b3` | 2026-12-04 | feat(web): add page-aware guidance to the sitewide Myra helper |
| `21d89048d4a5` | `c4cb72e8cc70` | 2026-12-04 | feat(media): add saved-persona avatar video attempt tool |
| `22fc1d00f2d8` | `daf47e058b43` | 2026-12-04 | docs(evidence): recheck Anam persona read permission |
| `250ad6759725` | `549dc472b82e` | 2026-12-04 | fix(api): load owner Anam persona settings from ANAM_ENV_PATH |
| `25a2fbcec2c3` | `5a78ed416108` | 2026-12-04 | docs(a11y): record cases skip-link verification and flake |
| `264ca6ad4d8f` | `34dfd8772f1f` | 2026-12-04 | docs(a11y): record 200% text reflow fix |
| `283c921731be` | `325e71dbde8a` | 2026-12-04 | fix(api): harden Anam host, cap, registry and E2E provider guards |
| `28f9dcc8c308` | `bc49a7c62680` | 2026-12-04 | docs(owner): update review actions after visual and six-account completion |
| `290175883744` | `7752ae1d684f` | 2026-12-04 | docs(status): reconcile current checkpoint and suite counts |
| `2b5053868197` | `5c999d8902af` | 2026-12-04 | style(myra): apply approved identity to guidance and live-avatar shells |
| `2be3593c78d9` | `d1dd686b13d3` | 2026-12-04 | docs(visual): record app-wide identity pass and screenshots |
| `2caf74200593` | `fe3d1ae9d5a1` | 2026-12-04 | test(web): cover teardown rejection, timeout and session cap |
| `2cd1758d3d27` | `fc9d2b3014a5` | 2026-12-04 | docs(evidence): record Legal Support Center verification |
| `2cfd3990e365` | `3cdd9f3f8aea` | 2026-12-04 | docs(status): add consolidated master-directive status report |
| `2e618a685975` | `17d81cf84d3d` | 2026-12-04 | feat(landing): match owner visual reference |
| `2ec5f9944476` | `6068ca886b54` | 2026-12-04 | docs(onboarding): record clean-checkout verification and flake |
| `2f807e17abf8` | `89802b9bc14b` | 2026-12-04 | docs(journey): record complete local guided journey evidence |
| `3176223e56f2` | `8e3a4d46600f` | 2026-12-04 | docs(presentation): update deck for live Anam Myra |
| `357a84aabc34` | `806ffc678d97` | 2026-12-04 | docs(walkthrough): add live Anam Myra test and configuration notes |
| `35ca961721af` | `52edd5743581` | 2026-12-04 | docs(landing): refresh owner review screenshots |
| `3936af98cec1` | `0ee666c018e1` | 2026-12-04 | docs(evidence): record live guided actions and provider blocker |
| `39b208e2ee37` | `021127c207ca` | 2026-12-04 | feat(a11y): add skip links to account and legal pages |
| `3be5c1447ba1` | `46015ec6983d` | 2026-12-04 | test(api): use final persona IDs and isolate config tests |
| `3d694a45df5e` | `5069ef20a6f4` | 2026-12-04 | docs(assisted-entry): refresh guided entry screenshot |
| `3e51e075f97c` | `fe24267119bb` | 2026-12-04 | docs(evidence): record persona guardrail disclosure |
| `3ea964b2d4bf` | `6b53e45c2cec` | 2026-12-04 | feat(web): connect live Anam Myra avatar with text fallback |
| `3f620d48cdf8` | `295f79451a8f` | 2026-12-04 | docs(evidence): record final persona independent verification |
| `3fc42315d5ad` | `96ed423b6697` | 2026-12-04 | feat(api): support owner-configured Anam persona id |
| `4106e49eff05` | `46fd5294261a` | 2026-12-04 | test(landing): cover focus, hover cancellation and ended guards |
| `4199b8f1441a` | `ef13ac6e69e0` | 2026-12-04 | style(app): remove orphan gold page strips |
| `426a4088178a` | `ea00a517fe6e` | 2026-12-04 | docs(owner): refresh six-account state and review links |
| `426a759268bc` | `8476458c6891` | 2026-12-04 | docs(owner): mark six-account isolation verified |
| `46ac2551da8a` | `709abc0c08a7` | 2026-12-04 | docs(a11y): record clean pointer-target verification |
| `48d8196a9022` | `73c4d73da082` | 2026-12-04 | docs(action-plan): record clean read-aloud verification |
| `49d2a048c1ff` | `86a87b84775c` | 2026-12-04 | docs(owner): add two-minute demo review action |
| `4a1d7e7c7e70` | `f0d5b9c27e72` | 2026-12-04 | docs(a11y): record skip-link target correction |
| `4b2252b703c3` | `9bc5064a3f51` | 2026-12-04 | feat(web): add official Legal Support Center directory |
| `4c457a1f9660` | `0f30c4e2e875` | 2026-12-04 | docs(onboarding): record read-aloud accessibility and counts |
| `4d301a6c47e1` | `1ec281c6b905` | 2026-12-04 | docs(status): record latest full-suite totals |
| `4d84279b89cc` | `f575054689fc` | 2026-12-04 | fix(myra): restore UTF-8 copy and harden live action lifecycle |
| `4e3a61a894f8` | `6135a7e602fc` | 2026-12-04 | feat(myra): add allowlisted live guided actions with confirmation |
| `51097125053b` | `17bbe528bc37` | 2026-12-04 | docs(assisted-entry): record browser verification and counts |
| `51b350233537` | `2fe2f83c76f1` | 2026-12-04 | fix(myra): process later verbal cancellations across caption updates |
| `52791a82fef2` | `dd4fa5d0138a` | 2026-12-04 | feat(web): approved landing, actual Myra avatar and universal local guidance |
| `52f285107501` | `086bb501e043` | 2026-12-04 | docs(acceptance): record focused Anam verification closure |
| `542ff0e37b6d` | `1dfab17fc293` | 2026-12-04 | feat(assisted-entry): read guided questions aloud locally |
| `5591e0c49343` | `7434f42532c5` | 2026-12-04 | feat(demo): seed and reset six synthetic cases with eighteen PDFs |
| `56ce79d81ff6` | `dda0458c966a` | 2026-12-04 | docs(presentation): show final persona and pending confirmation |
| `56eeb2397ff3` | `d26f199f9c04` | 2026-12-04 | docs(status): record final builder test totals |
| `570a3fed4eb2` | `436badd93fe1` | 2026-12-04 | docs(a11y): record skip-link clean-checkout verification |
| `57c71058548a` | `50e5c832b3c4` | 2026-12-04 | docs(assisted-entry): record guided question read-aloud |
| `5875d21be982` | `1d1ae357070e` | 2026-12-04 | style(myra): align signed-out and error shells with approved identity |
| `5a298e7b4ca8` | `e8ad55041ad3` | 2026-12-04 | docs(evidence): record final consent UI suite |
| `5a6f40097486` | `dfa9eb92bbed` | 2026-12-04 | test(a11y): add WCAG text-spacing reflow coverage |
| `5ad3b7b530ae` | `5169f0db43c5` | 2026-12-04 | fix(web): restore landing disclaimer and tablet spacing |
| `5bd02ed6dd24` | `7c4be6d32166` | 2026-12-04 | fix(api): fail closed when owner persona is missing |
| `5c16394c16a1` | `3917820e2b34` | 2026-12-04 | feat(web): restore original landing depth with authentic Myra video |
| `5eea3e9231e9` | `90eda4d009ce` | 2026-12-04 | docs(review): record read-aloud accessibility evidence |
| `607394adebfe` | `d943b368baa1` | 2026-12-04 | docs(onboarding): record accessible start choice and suite counts |
| `610cabe457b4` | `6bc2b9070afd` | 2026-12-04 | docs(status): record verified landing refinement |
| `61adaa25029d` | `5dade2fe45e7` | 2026-12-04 | style(landing): tighten reference proportions |
| `62c60e2bbe4c` | `4d5d8655d6ad` | 2026-12-04 | docs(a11y): record reduced-motion coverage |
| `6363b1283bd1` | `0cfc89dc202c` | 2026-12-04 | docs(evidence): record final Anam independent verification |
| `65d822f03396` | `c9f933a214e3` | 2026-12-04 | feat(web): add six fictional demo case gallery |
| `6615c10a8b77` | `0259743dafe9` | 2026-12-04 | fix(a11y): prevent horizontal overflow at 200% text size |
| `68986199f03e` | `495eb438e7d9` | 2026-12-04 | docs(a11y): record skip-target correction and counts |
| `692fa21fbc24` | `71a343218fba` | 2026-12-04 | feat(api): add server-side Anam session-token route and config |
| `6a1e9d12b689` | `e0b22a80d6d1` | 2026-12-04 | docs(presentation): add five-minute script and PDF deck |
| `6b0e0f8e838c` | `f93a85012e90` | 2026-12-04 | fix(web): guard live startup teardown across late SDK starts |
| `6c996673fbad` | `d3fa93a75ccd` | 2026-12-04 | docs(presentation): add speaker notes and image alt text to final slide |
| `6cbd0681f45e` | `ad57cb0b7285` | 2026-12-04 | fix(web): point guided human-support step at Legal Support Center |
| `6cc2ce671559` | `ecb12ce5804f` | 2026-12-04 | fix(web): invalidate pending Anam token on session change |
| `6d476cf13245` | `0000596fff84` | 2026-12-04 | docs(evidence): verify new persona via running server token |
| `6dd96bb16daf` | `5a26afe279aa` | 2026-12-04 | feat(a11y): add keyboard skip links to public pages |
| `6ef97f26edec` | `18ddf6de0ce4` | 2026-12-04 | docs(status): update final UI checkpoint |
| `70df21250af6` | `a6c123cf63c9` | 2026-12-04 | docs(presentation): refresh landing slide and final test totals |
| `711625906b21` | `3d91eb17f713` | 2026-12-04 | docs(landing): record owner reference match |
| `724e8e27b5f1` | `aec6d10b47d4` | 2026-12-04 | feat(myra): support safe verbal confirmation, cancellation and correction |
| `73320857def8` | `21a9c1366852` | 2026-12-04 | docs(presentation): add master Demo Day deck and recording outline |
| `74ef848b2330` | `b8c563d8dd74` | 2026-12-04 | feat(action-plan): add local read-aloud with stop control |
| `76e48758dd4f` | `d47949760c5b` | 2026-12-04 | docs(guidance): record local read-aloud stop |
| `774b1c7836a5` | `e3e5541bc7ab` | 2026-12-04 | feat(onboarding): add local read-aloud and focus for start choice |
| `77506eb889b8` | `8c6e08d526dc` | 2026-12-04 | docs(design): record OD-64 landing refinement approval |
| `7a958e2eb733` | `1c98ca94aa54` | 2026-12-04 | docs: record final assisted and owner-action status |
| `7ace1aa0b23e` | `bc5ebe7bb079` | 2026-12-04 | fix(demo): remove BOM from legacy seed script |
| `7c222c7da3d2` | `407ec2cc94c2` | 2026-12-04 | docs(a11y): record skip-link browser coverage |
| `7d4428215fb5` | `6744ebf9583e` | 2026-12-04 | docs(presentation): note silent video caption sidecar draft |
| `7d8485e65cf3` | `1ac7fc6348e5` | 2026-12-04 | docs(presentation): finalize Myra verification status |
| `7ddbe9e59827` | `45d343d62b39` | 2026-12-04 | docs(status): record presentation checkpoint |
| `7ea9aaf267c9` | `222108e2dac7` | 2026-12-04 | fix(a11y): target content after headers for skip links |
| `809682340f81` | `44abf91937a4` | 2026-12-04 | docs(design): record owner-approved landing refinement and screenshots |
| `815488d1cd82` | `7c7ba35e1c5e` | 2026-12-04 | docs(review): record clean-checkout read-aloud verification |
| `8340406ecc38` | `b72b8e88f844` | 2026-12-04 | docs(status): update skip-link verification |
| `84da36115f83` | `f10d6ef872f9` | 2026-12-04 | docs(status): reconcile latest accessibility checkpoint |
| `85c6d14a8a9c` | `b3a62fd0c62a` | 2026-12-04 | fix(landing): respect explicit pause and keyboard focus during hover playback |
| `8608d8fbde38` | `7fb7bd2d956a` | 2026-12-04 | fix(myra): process all caption revisions without window loss |
| `87c3afbca466` | `0fa8c8da0df1` | 2026-12-04 | docs(a11y): record clean skip-link verification |
| `88706fc43629` | `2975f08baa6f` | 2026-12-04 | docs(anam): record lifecycle fixes and ephemeral persona configuration |
| `88f7d89642eb` | `dd74ace40802` | 2026-12-04 | docs(evidence): record fail-closed Anam persona guard |
| `89678d4ea98c` | `bea51e768013` | 2026-12-04 | feat(web): replace Nuance disclosures with current Anam privacy terms |
| `8c09402f0d18` | `09d79e6efafe` | 2026-12-04 | feat(onboarding): add accessible guided or independent start choice |
| `8d0a94a4abdb` | `e9257b0d3f52` | 2026-12-04 | docs(evidence): record live action correction and browser blocker |
| `8d79544ca2f6` | `7617214e57b7` | 2026-12-04 | docs(assisted-entry): record guided read-aloud clean verification |
| `8de01997acbd` | `e784aa182378` | 2026-12-04 | docs(status): record final suites and demo seed |
| `92cc41757751` | `680dc8bbb242` | 2026-12-04 | docs(journey): record clean-checkout complete journey |
| `965a4fd09a9a` | `250fe0d8eed5` | 2026-12-04 | docs(evidence): reconcile final persona with earlier evidence |
| `9739b637374a` | `bbcf82a66903` | 2026-12-04 | docs(planning): record master directive, decisions and status |
| `97c08ff521ed` | `74cac1e741b9` | 2026-12-04 | docs(a11y): record pointer target coverage |
| `99f19a6d02b5` | `b9c2445abd99` | 2026-12-04 | docs(accessibility): record document-review read-aloud |
| `9b3743b72206` | `89cd65e47727` | 2026-12-04 | docs(evidence): record Anam avatar root cause and verification |
| `9b7c0781558d` | `674ddaa3f917` | 2026-12-04 | docs(assisted-entry): record guided manual entry evidence |
| `9c39ac695a9e` | `83b3255198e9` | 2026-12-04 | docs(landing): record video correction and owner-review evidence |
| `a175ae0f07f6` | `9668126f8f14` | 2026-12-04 | docs(a11y): record clean reflow verification |
| `a1de3e920296` | `decc66524484` | 2026-12-04 | docs(presentation): correct slide status bullets |
| `a261e6c6cac8` | `81540e0e2359` | 2026-12-04 | docs(evidence): validate owner avatar asset id |
| `a7067ea2343b` | `6aec5cae3a3a` | 2026-12-04 | docs(status): update master development progress |
| `aa07ef19e66f` | `9438d3122539` | 2026-12-04 | docs(a11y): record clean text-spacing verification |
| `ac881918204d` | `9d5a44888a07` | 2026-12-04 | docs(presentation): correct live persona configuration guidance |
| `ad57d0c34a63` | `6cf3a873ea28` | 2026-12-04 | docs(demo): verify six synthetic accounts and cases |
| `ad903c939cb5` | `0caee49b567a` | 2026-12-04 | fix(web): align cases guidance with available controls |
| `ae0ca672286a` | `57e1ac9b10ab` | 2026-12-04 | docs(evidence): record browser verification blocker and final suites |
| `ae7efc4d0179` | `d2c2468cec45` | 2026-12-04 | docs(design): record six-screen collage approval and status |
| `afc0e904f479` | `7b1f66f8e283` | 2026-12-04 | docs(a11y): record WCAG text-spacing coverage |
| `b003d46664d0` | `6bb0b510de13` | 2026-12-04 | fix(api): log Anam and Nuance provider availability separately |
| `b12241fbebb0` | `18f27b84a9ea` | 2026-12-04 | style(app): extend approved navy header band to cases and legal pages |
| `b1736413d880` | `c52b785926e0` | 2026-12-04 | docs(demo): remove absolute credential path |
| `b2cd253b5ce4` | `1056b35e089f` | 2026-12-04 | docs(status): record final full-suite totals |
| `b453043334c0` | `4a730302df02` | 2026-12-04 | test(a11y): verify reduced-motion hover suppression |
| `b7c91842f706` | `eb1abf4b2a68` | 2026-12-04 | docs(security): expand six-account isolation checks |
| `b8f44524a5e4` | `320331e749f7` | 2026-12-04 | docs(onboarding): record independent PASS and owner review |
| `b9a0004b0d32` | `20b5a4a76607` | 2026-12-04 | docs(onboarding): record read-aloud clean-checkout verification |
| `ba306269e9c6` | `662db191bafb` | 2026-12-04 | docs(evidence): record independent PASS for Anam backend |
| `baf67e79b70d` | `c525f114accc` | 2026-12-04 | fix(web): align page guidance with real controls and focus transitions |
| `baf9ce00983b` | `6145cd963f94` | 2026-12-04 | docs: record final suites and six-account pending window |
| `bc086054ad8c` | `9c915f329d52` | 2026-12-04 | feat(web): refine landing page to owner-approved simplified layout |
| `bc1d1e1a4d81` | `db6bb4a14faa` | 2026-12-04 | feat(assisted-entry): guide one manual detail at a time |
| `bcf338f865ec` | `02520b71d308` | 2026-12-04 | test(journey): verify complete local guided document journey |
| `be964805d8e5` | `d8540d9f9def` | 2026-12-04 | docs(security): verify six-account case isolation |
| `befec250bfe4` | `7a2e9b74b051` | 2026-12-04 | feat(demo): paced six-account synthetic seed script |
| `bfca9092d6ec` | `3fa971f40bd0` | 2026-12-04 | docs(evidence): record Anam provider disclosure audit |
| `bfff52556958` | `ccbb14792457` | 2026-12-04 | style(web): apply gold treatment to legal read-aloud control |
| `c00b0e2da2aa` | `0a122b2e3626` | 2026-12-04 | docs(presentation): update demo status on final slide |
| `c22d0d782cb5` | `b6458a9415ab` | 2026-12-04 | docs(presentation): update final suite count |
| `c2b055900ec6` | `9c68dd5a4087` | 2026-12-04 | docs(a11y): record skip links and suite counts |
| `c2fdc756d814` | `5254a34ff9dc` | 2026-12-04 | docs(presentation): update master deck test totals |
| `c4026b0ce53a` | `87631a58e31a` | 2026-12-04 | docs(planning): record approved Demo Day visual direction |
| `c45959428717` | `edffbba159a6` | 2026-12-04 | feat(landing): restore original layout with authentic Myra intro video |
| `c51b2b7111bb` | `39a4fb23dcea` | 2026-12-04 | docs(planning): remove absolute paths from status report |
| `c5529b073209` | `3256b9c2cd02` | 2026-12-04 | docs(presentation): refresh deck PDF and script counts |
| `c8691abffc86` | `9f47a11cce24` | 2026-12-04 | docs(evidence): verify saved persona avatar association |
| `c869e0e49276` | `24c7dcf2af46` | 2026-12-04 | docs(demo): add classroom Demo Day runbook |
| `cb164096e0de` | `1de44a2f64e6` | 2026-12-04 | docs(presentation): align final slide with current remaining work |
| `cd13eb5dcd3a` | `3ff291eacb4c` | 2026-12-04 | feat(guidance): add local step read-aloud with stop |
| `cd6cfc91cbef` | `e9bc4bf73b91` | 2026-12-04 | docs(presentation): mark avatar confirmation pending |
| `ce67eb5642a3` | `141ff7aa376d` | 2026-12-04 | docs(a11y): record private-cases skip link |
| `cf869d685fee` | `03162d957abe` | 2026-12-04 | fix(web): harden live Myra startup, stop and cancellation lifecycle |
| `d2477bb74fac` | `e5f05a4edfe1` | 2026-12-04 | docs(status): reconcile current checkpoint |
| `d2e75695839f` | `c0012a496263` | 2026-12-04 | fix(web): complete guided tour and sixteen fictional demo documents |
| `d306699ad57f` | `0598b053c62f` | 2026-12-04 | feat(myra): expand assisted entry with review prefill and verbal safety |
| `d5f0064e2c2c` | `c7bf8c1026cf` | 2026-12-04 | docs(design): record owner-approved Demo Day visual reference |
| `d6786e9318a9` | `cfd4d7c59b82` | 2026-12-04 | docs(presentation): update landing slide after owner review media |
| `d810d0000eb2` | `5a5bb8423505` | 2026-12-04 | docs(landing): refresh final playback evidence |
| `dd7be5d7fb0d` | `2c082a30a669` | 2026-12-04 | docs(status): record live actions, demo seed and blockers |
| `dd89a1598d61` | `47353cbe0df9` | 2026-12-04 | style(web): apply approved palette to account, cases and legal pages |
| `ddc9eae84960` | `4f098bda2396` | 2026-12-04 | feat(review): add local read-aloud with stop control |
| `de4056d4641b` | `7c1411e25a17` | 2026-12-04 | docs(anam): add exact owner steps for saved-persona tools |
| `dffcb979b226` | `7f42819862fa` | 2026-12-04 | docs(evidence): record verified master UI slice |
| `e224aec5b797` | `4526ecd71700` | 2026-12-04 | docs(evidence): record final Myra persona configuration |
| `e5e9b14984f5` | `6c56759f226c` | 2026-12-04 | docs(status): update backend checkpoint reference |
| `e9a4c8eeaad6` | `06f3103bd02d` | 2026-12-04 | fix(a11y): meet 24px pointer targets on landing navigation |
| `eac2670d0245` | `ddfd65a3138d` | 2026-12-04 | docs(landing): refresh owner-review media after hover fix |
| `eb1eb03b0c19` | `0726d7cdfc11` | 2026-12-04 | docs(status): update local journey suite counts |
| `ed8be9fd7f73` | `a27223e45e5f` | 2026-12-04 | docs(evidence): record applied persona and verified live voice turn |
| `ef573af97625` | `c4411e7c6a1d` | 2026-12-04 | test(web): cover guided completion focus and clean CSS comment |
| `ef65f3240df4` | `175a7395a7a2` | 2026-12-04 | test(assisted-entry): verify guided manual entry in browser |
| `ef6621315dd4` | `e10ce5610733` | 2026-12-04 | docs(presentation): correct intro and six-account status |
| `ef6b0cfb9c5b` | `adab32c98db6` | 2026-12-04 | docs(evidence): record live Anam Myra connection and config gap |
| `eff776514f11` | `cf2c3a0d7a96` | 2026-12-04 | docs(evidence): record app-wide page guidance |
| `f0fb46074816` | `9545c61f6f51` | 2026-12-04 | feat(a11y): add skip link to private cases page |
| `f1466710d800` | `f41b34625ba9` | 2026-12-04 | docs(status): record concurrent landing, tools, demo and security work |
| `f3a1558d625b` | `fd2451c38b3d` | 2026-12-04 | docs(visual): record clean-checkout verification |
| `f49d4fd699a4` | `dd5bbb59c36a` | 2026-12-04 | docs(guidance): record clean read-aloud verification |
| `faf7b6afc8cb` | `1a58a7a4b095` | 2026-12-04 | docs(acceptance): record live Anam free-tier integration status |
| `fbc10805fd73` | `856d2a9c6dfd` | 2026-12-04 | docs(evidence): record fail-closed Anam persona PASS |
| `fcc10f36cd15` | `4885a495724d` | 2026-12-04 | docs(evidence): record final backend suite pass |
| `fce08d12bfab` | `67a42f63b1f0` | 2026-12-04 | docs(security): record secret and publication check results |
| `ff0e34fe0e9d` | `d8505e31bd25` | 2026-12-04 | docs(feedback): record demo environment recovery and current PIDs |
| `034642414e72` | `2d6e207f60da` | 2026-12-05 | docs(story): correct the e0d0c5b scope claim after independent verification |
| `051a1236f1f0` | `3ba2e9059629` | 2026-12-05 | docs(process): record Codex VERIFIED for a842031 and the open flake risk |
| `0bb76ba2e3c6` | `865f30c50599` | 2026-12-05 | fix(voice): warn against sensitive dictation |
| `0e074c438850` | `d46d55ff8f4b` | 2026-12-05 | docs: record OD-61 verification state, limits and the integration gap |
| `0f27420dfb83` | `48db27e59637` | 2026-12-05 | docs: correct overstated presentation claims and record a rejected fix |
| `12067824f277` | `759ec1bb7a86` | 2026-12-05 | docs(presentation): add verified-state correction sheet for deck and demo video |
| `13ce2ed4ab70` | `4c1e9f5a49df` | 2026-12-05 | docs(process): record canonical repository roots and correct the Documents-clone misidenti |
| `19bcc533dd21` | `35f391d19988` | 2026-12-05 | fix(voice): qualify read-aloud speech service disclosure |
| `1f18fb3255f8` | `427ec681cca6` | 2026-12-05 | fix(voice): focus help and respect reduced motion |
| `243c57ee1f96` | `60f0d815ef02` | 2026-12-05 | fix(voice): restore voice-control capability and leave narration to Myra |
| `2b9be2ec3ff7` | `645d89b6e8c4` | 2026-12-05 | test(account): pin the replayed-deletion ledger state |
| `2f305533ed61` | `2a9eab9b3c7a` | 2026-12-05 | fix(account): keep deletion outcome uncertain across retries and close |
| `305bb947d798` | `e092234f3f0a` | 2026-12-05 | fix(account): refuse recovery at the service layer too (OD-61) |
| `30eaac7c68e8` | `eb975d4d522c` | 2026-12-05 | docs(process): record durable agent coordination state |
| `318de208d922` | `3c54fad49bd0` | 2026-12-05 | fix(voice): restrict voice back to allowlisted history |
| `34070034647e` | `64ae46ef139f` | 2026-12-05 | docs(process): record E1-S3 deletion delta and a cheap resume path |
| `346465019b51` | `19ceb9851de9` | 2026-12-05 | fix(account): record no backup expiry for immediate deletion |
| `349141ed95d1` | `f050e563c646` | 2026-12-05 | fix(voice): disclose browser speech service and cleanup test stub |
| `3c828c125d73` | `bc5e1a2ba6db` | 2026-12-05 | feat(landing): hold smile frame and add microphone voice help |
| `3ff58a82dbe1` | `19d5e6e08c95` | 2026-12-05 | test(voice): assert complete privacy disclosures |
| `4167ea1491d5` | `ae7088cd0715` | 2026-12-05 | docs(story): confirm the recovery endpoint is registered unconditionally |
| `456fe6349e65` | `93be6b9c50ef` | 2026-12-05 | docs(voice): correct browser speech privacy disclosure |
| `461a13ae44e2` | `cf3894ec58c0` | 2026-12-05 | docs(voice): record safe-back PASS and 1432 tests |
| `46ca423966b6` | `9242068fb971` | 2026-12-05 | docs: record Myra companion round-1 verification as CHANGES_REQUIRED |
| `480ef334a235` | `70f02203cd55` | 2026-12-05 | docs(voice): record clean browser checkpoint |
| `49edb936fbe4` | `77abfeee708c` | 2026-12-05 | docs(voice): record complete dictation warnings |
| `4bd74a4193d2` | `799a9ea45cc7` | 2026-12-05 | docs(presentation): dated refresh and runbook addendum for the integrated candidate |
| `4be546e3ffca` | `1c7ac30a0496` | 2026-12-05 | docs(story): record the measured removal inventory for the recovery endpoint |
| `515cd3d5911f` | `327833b5249c` | 2026-12-05 | docs(voice): qualify read-aloud privacy disclosure |
| `5a37c65d6b93` | `bf8d274c0f03` | 2026-12-05 | docs(story): refine the E1-S3 delta after reading the deletion service |
| `5c80cecb1084` | `75ce217151b3` | 2026-12-05 | docs(story): scope E1-S3 seven-day deletion against the existing subsystem |
| `5d1e7130066f` | `8d73e371cd66` | 2026-12-05 | feat(voice): add local app-wide voice control foundation |
| `5fb64f117696` | `0d5496f5a41c` | 2026-12-05 | test(config): allow external-server Playwright runs with a natural exit |
| `61155c09f49d` | `0f307dd06fef` | 2026-12-05 | docs: record the Myra sitewide video companion requirement |
| `63f1ca697184` | `17945f39b090` | 2026-12-05 | fix(voice): complete browser speech disclosure |
| `651192b35c4a` | `adceffeb5cb6` | 2026-12-05 | test(e2e): align phone disclosure assertion with the approved landing |
| `67fc65d05839` | `dbba1b8c22cd` | 2026-12-05 | fix(private): fail closed when the PDF deadline override is used outside tests |
| `68e3bd43f225` | `01794f92279c` | 2026-12-05 | feat(voice): dictate supported manual-entry answer with review |
| `69da561a3674` | `d6e43c71ea99` | 2026-12-05 | docs(landing): record clean final browser checkpoint |
| `6f0f334335fd` | `a0c34d281b10` | 2026-12-05 | fix(private): make the PDF parse deadline overridable for tests only |
| `732bc45384e7` | `0667b358114c` | 2026-12-05 | test(private): give the PDF worker lifecycle test its own wall-clock bound |
| `7455acfd8d33` | `d49712598a26` | 2026-12-05 | docs: reconcile documentation contradictions and record round-3 verification |
| `77b7f16943b3` | `664c8101265e` | 2026-12-05 | feat(web): persistent shell with a sitewide Myra video companion |
| `7c73ef69ccdd` | `cecf8b2d59b4` | 2026-12-05 | docs(voice): record supported voice entry and 1433 tests |
| `7dbf14eda253` | `5b8595c7a386` | 2026-12-05 | docs(story): add an executable blueprint for the immediate-only deletion slice |
| `81bef6e2f404` | `ec4d04835c85` | 2026-12-05 | docs(process): record OD-61 verification state and the layer-mismatch lesson |
| `91f2a43776fe` | `65c7db2368b5` | 2026-12-05 | test(voice): fix recognition fixture typing |
| `934fa1d01488` | `fc231878b449` | 2026-12-05 | fix(voice): hold browser speech until Myra teardown is confirmed |
| `9e2ec453af4b` | `cbc197f9f2ba` | 2026-12-05 | fix(account): remove the legacy recovery-verify endpoint (OD-61) |
| `a842031c2bd7` | `22a7783fd709` | 2026-12-05 | fix(voice): keep Myra guard and speech gate held after unconfirmed teardown |
| `abfc0de85527` | `e7c5214e2223` | 2026-12-05 | feat(account): accessible OD-61 account deletion confirmation |
| `affa5a4f9284` | `64146dd511dc` | 2026-12-05 | docs: record companion round-2 verification and the remaining gates |
| `b157cd9a555b` | `8d8d6f39f888` | 2026-12-05 | fix(web): companion controls, mobile sheet, shell focus and one /myra owner |
| `b574fac42979` | `da8aaecb5c6a` | 2026-12-05 | docs(voice): record privacy review PASS and final suites |
| `b61f5c8823d1` | `ff7bb228ed08` | 2026-12-05 | fix(account): stop labelling the immediate-mode purge target as the 7-day maximum |
| `bc015e073ba2` | `ef5a859fb9a7` | 2026-12-05 | docs: correct the approved avatar name to Mia and record the amendment |
| `be9a610b168f` | `7752d44cca01` | 2026-12-05 | docs(evidence): record independent verification and backup retention limits |
| `d813fa53f06e` | `f8bca3757cb0` | 2026-12-05 | docs(landing): record smile intro and voice-help verification |
| `d9f9e9211b24` | `fd943736fe7a` | 2026-12-05 | docs: record integration decisions and independent verification state |
| `da93f221e3af` | `dcfb82ccbd0b` | 2026-12-05 | docs: correct amendment errors, remove absolute paths, normalise encoding |
| `dd44dbc05ede` | `46a8022467bd` | 2026-12-05 | merge: integrate verified UI 2a9eab9 into verified backend d46d55f |
| `dd8d8053b929` | `3bd73aad1e44` | 2026-12-05 | docs(voice): record local voice foundation and review assets |
| `df951f3d23cc` | `02c1f0108f69` | 2026-12-05 | feat(account): refuse recovery mode and accept immediate deletion only (OD-61) |
| `e27d183bdaf1` | `cc0cd5c16105` | 2026-12-05 | docs(process): record Codex VERIFIED for c04d57a and the accepted harness-budget risk |
| `e6c8ac4a8351` | `a4204f499998` | 2026-12-05 | docs: classify the final consolidated MVP scope |
| `e839fc14c461` | `bd87fb88f546` | 2026-12-05 | docs(verify): record voice checkpoint and clean-unit caveat |
| `e856842c66d9` | `e0d0c5bc7849` | 2026-12-05 | refactor(account): drop the unreachable recovery_pending result contract (OD-61) |
| `f0e1437e542f` | `06df7135cf13` | 2026-12-05 | docs(story): correct three inaccuracies flagged by independent verification |
| `f4a2ca3101cd` | `c04d57a6d0e6` | 2026-12-05 | test(config): give the server project a harness budget above its 8 s engine limit |
| `fea6b5f07fe6` | `6768b3b76fda` | 2026-12-05 | docs: record final verification, flake characterisation and closeout |
| `ff6d163e9e45` | `822ff0f4f56c` | 2026-12-05 | fix(voice): never attribute browser read-aloud to Myra or let it overlap her |
| `057acbd8c7e2` | `adcd18703537` | 2026-12-06 | merge: group Myra consent and fit the docked card to the viewport |
| `07162ee639cb` | `6e27b2bf29cf` | 2026-12-06 | docs: record the final UI round, zero-violation audit and multilingual blocker |
| `0b7e4c250cd1` | `7feaa89fa9ca` | 2026-12-06 | feat(web): dock the Myra companion in the dashboard welcome column (approved direction) |
| `1ab5a5961811` | `bbe3618eac35` | 2026-12-06 | fix(a11y): let the landing brand link use its visible text |
| `1d8089921d1e` | `b1533793f553` | 2026-12-06 | test(a11y): add approved axe tooling and record the baseline |
| `213c601cd058` | `2a897b475ed9` | 2026-12-06 | feat(ui): rebuild Myra to the approved dashboard and video-tile storyboard |
| `231f3d283aef` | `5a5c92e1530f` | 2026-12-06 | docs: record the natural-exit browser verification and flake classification |
| `24f4fd786e7b` | `df6d5f47bb71` | 2026-12-06 | merge: integrate the completed English/Spanish page coverage |
| `2e9c537ae582` | `14b9395461ab` | 2026-12-06 | feat(server): account-scoped saved legal resources (OD-4) |
| `33b76ed6a69a` | `a5cde9a704f5` | 2026-12-06 | docs(evidence): audit authoritative source reachability |
| `3b8fbebd195d` | `b52f71351a09` | 2026-12-06 | fix(web): translate dashboard guidance choice and fictional cases (E1-S3 i18n) |
| `3bde313d6df6` | `f0d1647b88d2` | 2026-12-06 | docs(design): add design-skill assessment and repeatable capture script |
| `3be72f666e65` | `01ac67cf3e75` | 2026-12-06 | fix(web): group Myra consent with its disclosure and fit the docked card to the viewport |
| `3fabc60706e7` | `77696dd64bd2` | 2026-12-06 | fix(a11y): honour a reduced-motion change made just before navigating |
| `48b2da69ebfe` | `ba0d86ff043c` | 2026-12-06 | docs: record multilingual and authoritative RAG checkpoints |
| `49292511fde0` | `1fe40680e4fe` | 2026-12-06 | docs: record the translation completion and independent PASS |
| `4e6c21c4f7fc` | `d21552e5e438` | 2026-12-06 | feat(legal): add a separate authoritative official-source retrieval path |
| `4faa87660f1d` | `d51db7a04efd` | 2026-12-06 | docs: record independent PASS for the multilingual and RAG candidate |
| `50f6715d86dd` | `2717af5d83c8` | 2026-12-06 | feat(web): one integrated Myra, no size controls or choice banner, FLIP move to PiP |
| `5565cce35939` | `ac7eba2459b8` | 2026-12-06 | fix(ui): give a small Myra's warnings and captions their own space |
| `577922f81fbd` | `6092f8e83633` | 2026-12-06 | feat(web): initial English/Spanish interface layer (E1-S3 i18n) |
| `5c5ec3fd7a97` | `f1e7ede7d7a5` | 2026-12-06 | merge: translate the dashboard guidance choice and fictional cases |
| `5e02d0feb257` | `2fd5c8a7e4a9` | 2026-12-06 | docs: record the final UI PASS and the reduced-motion correction |
| `699dcceeb30f` | `c4c85ab7b19d` | 2026-12-06 | test(e2e): update the companion layout test for removed size controls |
| `6c61c7859b8b` | `55132fe90aa2` | 2026-12-06 | merge: integrate the verified English/Spanish interface layer |
| `89779aec6474` | `e919a9abfd8d` | 2026-12-06 | docs(design): record the approved-direction delta and baseline screenshots |
| `89efcac4b5f2` | `97b4d2ccc2ae` | 2026-12-06 | feat(ui): go straight to the dashboard and show the approved home layout |
| `8e479d4d58c8` | `5f0f01ccddca` | 2026-12-06 | docs: investigate the native-containment flake and refresh the owner guide |
| `9961175b1cce` | `b471b5158f57` | 2026-12-06 | feat(web): translate the deletion result, live dashboard and live-panel names |
| `aae7ba063a15` | `3e8b031d3ce2` | 2026-12-06 | merge: dock Myra into the dashboard welcome column |
| `af925a2ac63d` | `637ffd81a60d` | 2026-12-06 | test(a11y): assert the brand link by its visible accessible name |
| `b33d38a37696` | `9906cf9dcd7f` | 2026-12-06 | fix(a11y): restore demo-card surface and meta contrast |
| `b64c809ae82d` | `3bcd629b71a5` | 2026-12-06 | fix(ui): address Codex review of the onboarding and Myra changes |
| `be16b1a933eb` | `b8c9bd587dba` | 2026-12-06 | fix(web): fit the Myra auth card on narrow viewports |
| `c4a5c830556a` | `cba3755045f1` | 2026-12-06 | merge: one integrated Myra, no size controls or choice banner, FLIP PiP |
| `c84174198df2` | `b7dd9e772186` | 2026-12-06 | docs(design): record the approved visual direction and verification |
| `cd3af8cfde6c` | `8a2a732be767` | 2026-12-06 | feat(ui): give Myra's still portrait a gentle closed-mouth smile |
| `cdeb72ea0426` | `0c37888caecf` | 2026-12-06 | feat(web): translate deletion failures and the live Myra panel's remaining text |
| `e95486b7a91d` | `23330ed148f3` | 2026-12-06 | feat(web): translate the privacy page and the shell page-load fallbacks |
| `ec51cfe4d24f` | `2e89945f13f6` | 2026-12-06 | docs: record overnight authorized work and gated assessments |
| `f0508bb82760` | `52386a509199` | 2026-12-06 | merge: complete Spanish coverage for deletion, live panel and privacy |
| `f0d5e89dd403` | `be5c77f168df` | 2026-12-06 | docs: record the overnight PASS and the future enhancement register |
| `f22911386685` | `6d3b746599c7` | 2026-12-06 | feat(legal): surface authoritative official sources in the legal page |
| `f712d6e95b2a` | `62d5d912d3d5` | 2026-12-06 | feat(web): translate the live Myra panel's alerts and the privacy Anam summary |
| `fd017ac462cc` | `cddf46d57e76` | 2026-12-06 | feat(web): translate legal search, account, cases, Myra and dashboard home (E1-S3 i18n) |
| `0265177d0090` | `4f2bc8eb4536` | 2026-12-07 | fix(myra): remove the outdated free-plan wording from the call disclosure |
| `029a388b5abb` | `f857bae8ff88` | 2026-12-07 | feat(resources): show each saved page's summary and limits |
| `045407c39356` | `e213350b1dcb` | 2026-12-07 | feat(myra): greet in the selected language and handle drafting requests in the app |
| `05d5f01c4b2a` | `820678a6c891` | 2026-12-07 | feat: warmer dashboard introduction with a short disclosure |
| `0c8903d94a49` | `e218427a202d` | 2026-12-07 | fix(drafts): a slow approval honours consent taken back meanwhile |
| `10bfa75a7c01` | `8f11195356d9` | 2026-12-07 | feat(documents): say each document's kind, spell Spanish correctly, offer none when readin |
| `15061c6ebda7` | `9904538008d6` | 2026-12-07 | merge: fix/draft-approval-f08-2026-12-07 |
| `19428835e619` | `c5ba7e526fd3` | 2026-12-07 | fix(account): bring the result message into view |
| `1a894e207761` | `5572f0fe8c66` | 2026-12-07 | feat(server): fictional demonstration documents with a fail-closed extraction allow-list |
| `1b66e45539ff` | `bf0ea1106a80` | 2026-12-07 | Merge branch 'feature/ui-workflows-2026-12-07' into integration/e1-s3-ui-2026-12-05 |
| `1b791a818a2b` | `cd281149bd27` | 2026-12-07 | merge: Myra conversation changes with Document Assistance |
| `1be3237860bf` | `529eeef1286e` | 2026-12-07 | feat: let the Legal Support directory organisations be saved |
| `1c75ab35cb0c` | `dff204f2dd13` | 2026-12-07 | docs: record Myra's published settings and the live check findings |
| `1df31844debe` | `97b691a08fd3` | 2026-12-07 | merge: save-and-resume API with session-bound writes |
| `1f4a28b6f4e3` | `e69c74db9400` | 2026-12-07 | docs: record owner-approved live limit change |
| `1f97c97be310` | `986785a059e1` | 2026-12-07 | fix(anam): no browser-reported refunds, and sign-in required to read usage |
| `24009c6768ba` | `39236cf606c5` | 2026-12-07 | fix: say ticks are saved only when they are; hide only known cue tags |
| `24cd30f4b370` | `e28940601b17` | 2026-12-07 | docs: record the final run of the UI-only browser suite |
| `299dc052d12b` | `d1961630ec87` | 2026-12-07 | docs: record the review pass and local integration of efb89ae |
| `2bee3b268fa9` | `f0fa2fc9b357` | 2026-12-07 | merge: items 1 to 3 review fixes into the items 4 to 6 branch |
| `2cfc853c653a` | `deb640099a57` | 2026-12-07 | merge: privacy restore fix into the draft-approval fix for joint verification |
| `2ddf638c6896` | `b8dfcd50ccab` | 2026-12-07 | docs: record builder results for the live-check fixes and saved ticks |
| `2edc6885ff3b` | `328f9f333d36` | 2026-12-07 | Merge commit '42cb074' into verify/items-4-6-2026-12-07 |
| `2f33491cced9` | `89caca246397` | 2026-12-07 | fix(ui): keep the sign-in link inside its sentence under the progress steps |
| `2f3cbf524f28` | `012e7758750d` | 2026-12-07 | test(e2e): document assistance in a real browser |
| `2f7591cd0292` | `737a40ece3c4` | 2026-12-07 | fix(myra): live captions as Myra speaks, and end the session on reload |
| `2f9881d3d306` | `3ebee077a8c7` | 2026-12-07 | feat(documents): choose a fictional document and carry it through review and plan |
| `2fb3e4523980` | `7286cab96c8d` | 2026-12-07 | Merge branch 'integration/e1-s3-ui-2026-12-05' into feature/ui-workflows-2026-12-07 |
| `3185a693d700` | `e401f32daa30` | 2026-12-07 | feat(i18n): Spanish typed details, reader update notice and voice help |
| `33e7655fbf39` | `2eb23cbdf704` | 2026-12-07 | test(i18n): include the new minutes-limit alert in both catalogs |
| `344b1d5c7230` | `94548ed2944e` | 2026-12-07 | docs: correct the live-usage contract after independent review |
| `367d021fd63d` | `2b4dfafcf0b5` | 2026-12-07 | test(e2e): run with document reading on, using the demonstration documents |
| `38f6037adede` | `c7efdf837afa` | 2026-12-07 | merge: fix/session-boundary-2026-12-07 |
| `39efc821f293` | `dbd71d8bc416` | 2026-12-07 | merge: Myra storyboard, onboarding and dashboard (feature/ui-myra-experience-2026-12-06) |
| `3d1c14f4e019` | `2d59979b25ba` | 2026-12-07 | test: correct the new screen contrast test; record the third items 1 to 3 review |
| `43763caacc07` | `8d0c48d02d5e` | 2026-12-07 | docs: items 4 to 6 evidence and the unexplained browser stall |
| `449bcf11440a` | `63f6394d9c4f` | 2026-12-07 | test: make the contrast check and three empty assertions able to fail |
| `4a54152d9452` | `8c6952955982` | 2026-12-07 | feat: derive action plan and path progress from verified activity |
| `53302db8a3c0` | `833fc2058651` | 2026-12-07 | merge: Spanish voice and text help, page offers, busy file check wording |
| `54df74ffd8b6` | `44fa32a47f6c` | 2026-12-07 | docs: record the integration verification and controlled live Myra test |
| `5646285b9fd0` | `189140e1bb3f` | 2026-12-07 | fix: tell Myra the app cannot send, hide stray cue tags, ignore late dictation |
| `56fbd0e4f0a8` | `5e7ffd0bbb0a` | 2026-12-07 | fix: keep text readable on hover, focus and press across the app |
| `574b89f9b382` | `05aeb34e22da` | 2026-12-07 | fix(drafts): withdrawn approval survives a reload; early typing is not lost |
| `57608f287e26` | `663fc1638245` | 2026-12-07 | fix(private): report a busy file check as retryable, not as an invalid file |
| `5b38d0b3445b` | `d5c9c001c78a` | 2026-12-07 | fix(cases): say the file check is busy instead of invalid or uncertain |
| `6545e40e5579` | `4b992b4b9f86` | 2026-12-07 | test(e2e): guard that the phone video tile never traps a page control |
| `65fa7636b046` | `f513f2c95711` | 2026-12-07 | feat: one demonstration notice and plain names across the app |
| `6682b79c82b3` | `d3d1e84ce990` | 2026-12-07 | fix: working Legal Services Corporation link; label the American Bar Association outage |
| `671e4d2da9c5` | `a6850baf3895` | 2026-12-07 | feat(anam): server-side live-session usage guard |
| `67eaa20244a2` | `a75475ed1c69` | 2026-12-07 | fix(api): bind writes to the signed-in session and make draft saves conditional |
| `6a5bd5330365` | `19c8e883f71a` | 2026-12-07 | merge: owner refinements 1 to 3 for verification |
| `6ada47c91023` | `cbe886dcf6db` | 2026-12-07 | fix(myra): say the 2:30 stop is a browser timer |
| `6df49f0836d5` | `8605d9bb5c97` | 2026-12-07 | merge: server side of activity-derived progress |
| `6e3c2d31d66d` | `8707a1ece1dc` | 2026-12-07 | feat: store action plan ticks per account (ids only) |
| `6f41f53cedef` | `542cb2c7f6f4` | 2026-12-07 | merge: contrast check and test corrections from the items 1 to 3 review |
| `6f7e6afcc74b` | `b662d6ff92c9` | 2026-12-07 | feat(ui): approved sidebar, one Document assistance entry and a Settings page |
| `724cdfce1db2` | `493c5065e10d` | 2026-12-07 | test: keep the interface-only browser suite away from any running API |
| `75626dd130bd` | `5a9603b46796` | 2026-12-07 | fix(ui): keep Myra in view during a call |
| `76f3a6d0e641` | `308320364938` | 2026-12-07 | merge: retryable busy file check |
| `78462cdd320b` | `a18dfab518e9` | 2026-12-07 | merge: Myra live-check fixes and saved action plan ticks |
| `791c05e750a1` | `d2c0414fdcbe` | 2026-12-07 | test: browser legal expectations follow the new sample wording |
| `79f32204c657` | `ed7bc3cd1459` | 2026-12-07 | Merge branch 'feature/ui-workflows-2026-12-07' into integration/e1-s3-ui-2026-12-05 |
| `7a59d0491288` | `eb10e8c7e929` | 2026-12-07 | feat(legal-support): urgency guidance, background-report resources and Spanish |
| `7ee60c8ab9b3` | `daa3ce41c95e` | 2026-12-07 | feat(api): account save-and-resume and encrypted employment-notice draft (provisional) |
| `7f74c55d07d5` | `cc33f1ba742d` | 2026-12-07 | Merge branch 'feature/ui-workflows-2026-12-07' into integration/e1-s3-ui-2026-12-05 |
| `816d9bdc58bd` | `b63fd464c26d` | 2026-12-07 | fix: working Legal Services Corporation link; label the American Bar Association outage |
| `865e098bea48` | `0c18f6bc57ac` | 2026-12-07 | docs: record BGLAD run 1 findings |
| `868d856bdddb` | `e484ee929cae` | 2026-12-07 | Merge branch 'feature/backend-save-resume-2026-12-07' into integration/e1-s3-ui-2026-12-05 |
| `86f3df50f4aa` | `fe837cc9a7a9` | 2026-12-07 | docs: morning handoff and overnight evidence |
| `87e529f75f3f` | `5b66783ee972` | 2026-12-07 | fix(drafts): a cleared draft can no longer come back approved |
| `883186e49b9b` | `3665a7211e71` | 2026-12-07 | merge: server-side Anam usage guard |
| `883e737e3a12` | `657d7df4c612` | 2026-12-07 | feat: guided court-record help, simulated and said to be |
| `88f780b4e83b` | `7de53fa67855` | 2026-12-07 | feat: let the Legal Support directory organisations be saved |
| `89ac3fb774f2` | `799ffc3a5796` | 2026-12-07 | feat(i18n): Spanish action plan and court records |
| `8d507a29536d` | `4a3a1cac723d` | 2026-12-07 | test: contrast checks for the conversation, court and plan-note screens (first run to foll |
| `91102c20b499` | `36a863d19125` | 2026-12-07 | fix: show saved directory organisations in Spanish with their Spanish page |
| `912b18b7528f` | `6177599e37dc` | 2026-12-07 | fix: visible focus outlines everywhere; the check now measures field text and outline cont |
| `9212ce689f66` | `8c6d40e79d52` | 2026-12-07 | merge: feature/demo-documents-2026-12-07 |
| `9242f8503ab9` | `86cb01a66f9a` | 2026-12-07 | docs: record approval of simulated court retrieval with official lookup |
| `924cb83835b6` | `60400e83db83` | 2026-12-07 | feat(ui): offer to continue the employment walkthrough where the account stopped |
| `9255e27672bc` | `9dea00b1281c` | 2026-12-07 | docs(process): overnight execution checkpoint |
| `9652b441974b` | `1d559b53b70c` | 2026-12-07 | fix(i18n): Spanish for the review screen loading, empty and failed-delete states |
| `99ea81d11c4c` | `9448b27d648e` | 2026-12-07 | merge: save-and-resume screens, Myra three states, Spanish walkthrough, Legal Support |
| `9bf183dbb74c` | `efb89ae8847b` | 2026-12-07 | test: expect additive drafting in the translated Myra tests |
| `9daeb1b0f218` | `5458209bdbb5` | 2026-12-07 | docs: place the verification results under their heading |
| `9df9930254ee` | `fd5cb6b01ca8` | 2026-12-07 | docs: record live Myra results |
| `9e53a2184326` | `b09f831d27ae` | 2026-12-07 | docs: remove a local folder path from the overnight log |
| `9e7c28cf4b29` | `a3053e0accee` | 2026-12-07 | test(e2e): let a document finish reading before the next test starts one |
| `a2f9f6660110` | `76e13b995127` | 2026-12-07 | docs: record Myra storyboard verification and limitations |
| `a7fb5b0354ea` | `b262b87c7fae` | 2026-12-07 | fix: drop a redundant picture rule; record the phone layout effect |
| `a892b87c3833` | `75c359f962a1` | 2026-12-07 | feat: Myra shows checked legal resources in conversation, with save |
| `ab8d98da552a` | `4c95902adcec` | 2026-12-07 | fix(web): keep Myra's slide inside the screen so narrow phones never scroll sideways |
| `ac3f34a3c626` | `8cf05472af45` | 2026-12-07 | feat(ui): add calendar entry for a date correction |
| `ac999b3b0f44` | `7f572c4d9925` | 2026-12-07 | docs(privacy): reproduce and narrow the intermittent browser stall |
| `b0c37fe67852` | `df041e3d9472` | 2026-12-07 | fix(settings): say how live minutes are counted, and require sign-in to see them |
| `b11007106934` | `89ac1dbff88e` | 2026-12-07 | fix(myra): offer the requested page when the provider sends no tool call |
| `b2e2afa9e11c` | `37528d0025ae` | 2026-12-07 | docs: record the 2026-12-07 approvals and Myra's original persona settings |
| `b308fd9fcd90` | `4986c87181a1` | 2026-12-07 | fix(progress): a late refresh keeps the person's newer change |
| `b5a1fe3883e7` | `66ab20678a7e` | 2026-12-07 | feat: Myra's text guide asks about steps done outside the app |
| `b6de96622133` | `42cb0749f732` | 2026-12-07 | test: count only a solid mark on the control as visible focus |
| `b8a160cde777` | `74a976a97ee1` | 2026-12-07 | merge: Spanish walkthrough, Legal Support, approved sidebar, Myra states, plan and court r |
| `b8efe8de6e8a` | `bc4ec2b8ea51` | 2026-12-07 | fix(drafts): approve only while the account still holds the words that were read |
| `bb0249f37bfa` | `cfb68f99b3ab` | 2026-12-07 | docs: record the legal page failure, its cause and the passing run |
| `bb6c2fafc788` | `e2e4641624cb` | 2026-12-07 | test: carry the item 3 wording into the UI-only browser suite; record the second review |
| `bbebc802a609` | `77fac434b9a5` | 2026-12-07 | Merge branch 'feature/ui-workflows-2026-12-07' into integration/e1-s3-ui-2026-12-05 |
| `bc8f3c199ef1` | `9b29bec1caff` | 2026-12-07 | docs: legal coverage assessment for owner approval |
| `bfb0662b9cb2` | `27341126a9ef` | 2026-12-07 | fix(privacy): drop dashboard, Myra page and voice state when the account changes |
| `c33ade35265a` | `b5fb591f21b4` | 2026-12-07 | feat(ui): save and resume the response draft and track the five-step path |
| `c3dcd31d315b` | `fb6abf03c836` | 2026-12-07 | fix: ignore dropped speech recognizers and never replace draft words |
| `c5bbfabc2292` | `79fc42f912bd` | 2026-12-07 | docs: record the 2026-12-07 owner directive and deferred items |
| `c6f98017b917` | `6feea26c9c16` | 2026-12-07 | fix(drafts): withdraw an approval that lands after the draft changed |
| `c82d8e4408b3` | `b3f4051b8f83` | 2026-12-07 | docs: overnight checkpoint at 03:20 |
| `ce7a7bae7fd2` | `e77a1ccb84e1` | 2026-12-07 | feat(i18n): Spanish text guide with the same refusals to decide outcomes |
| `d021231e4135` | `be511174e05c` | 2026-12-07 | feat(myra): standby, live and text-only states with inactivity termination |
| `d074656d3954` | `c302c686b09a` | 2026-12-07 | Merge branch 'feature/ui-workflows-2026-12-07' into integration/e1-s3-ui-2026-12-05 |
| `d108fb4734f8` | `d34a2b810ec9` | 2026-12-07 | fix(ui): lay out the typed-detail and court-search forms; Spanish avatar attribution |
| `d1b61f1aff26` | `d89b5922fa38` | 2026-12-07 | Merge branch 'feature/ui-workflows-2026-12-07' into integration/e1-s3-ui-2026-12-05 |
| `d270f3b6f544` | `dc43e00fc691` | 2026-12-07 | docs: classify the 31 interface-only suite failures |
| `d7f70fe7a79e` | `b62bbb2af66b` | 2026-12-07 | fix(privacy): reload a restored page so it cannot show an earlier account |
| `dc3b8fb17ee3` | `44fc4ab67432` | 2026-12-07 | merge: integration documentation for joint verification |
| `dc67bf6974c9` | `4d59945dd491` | 2026-12-07 | docs: record independent verification of saved ticks and Myra wording fixes |
| `de9af9a34086` | `18da4177bba3` | 2026-12-07 | feat: Myra asks before marking steps done outside the app |
| `df01c08be70d` | `9aa55b5b1384` | 2026-12-07 | fix: a search made right after signing out elsewhere is no longer cancelled |
| `df49aead6b2e` | `8340142c7d40` | 2026-12-07 | docs: record the owner's six final MVP refinements |
| `dfa2bd52b91a` | `cdf308795106` | 2026-12-07 | fix: keep Myra's button on a small phone screen under a warning |
| `e63af82fc9b9` | `2776fd43e4b9` | 2026-12-07 | feat: keep action plan ticks with the signed-in account |
| `e6cc49042548` | `6feb0bbd1997` | 2026-12-07 | docs: record the owner's legal coverage approval and verification directions |
| `e96173e53a6c` | `02d92c55ab0d` | 2026-12-07 | feat(myra): say when the app's live-minute limit refuses a call |
| `eae60b5bb531` | `73c86c169e1d` | 2026-12-07 | docs(design): Myra expression alternatives for owner review |
| `ec283a716e35` | `3885a13932a1` | 2026-12-07 | Merge branch 'feature/ui-workflows-2026-12-07' into integration/e1-s3-ui-2026-12-05 |
| `edd6a36ab8d5` | `a926cd18df29` | 2026-12-07 | Merge branch 'feature/ui-workflows-2026-12-07' into integration/e1-s3-ui-2026-12-05 |
| `f24f765d4c27` | `335c49eca78f` | 2026-12-07 | Merge branch 'feature/ui-workflows-2026-12-07' into integration/e1-s3-ui-2026-12-05 |
| `f484040c72c6` | `3c5ad8b9dbb0` | 2026-12-07 | feat(ui): save, list and remove official legal resources (OD-4) |
| `f4cb5a55cc1b` | `52d619ebbe43` | 2026-12-07 | feat: show action plan and path steps done from verified activity |
| `f8208742c0a2` | `8f470bca2501` | 2026-12-07 | fix(drafts): a withdrawal wins even when it reaches the server before the approval |
| `fa30de94ff73` | `8bbfb469c6b6` | 2026-12-07 | merge: account-scoped saved legal resources (feature/backend-resources-2026-12-06) |
| `fab378d90917` | `a0240494f68c` | 2026-12-07 | feat(myra): use the owner-approved warmer portrait (option B) |
| `fca8cfb4b1e0` | `77929ecb87b2` | 2026-12-07 | feat(i18n): document walkthrough and review in Spanish |
| `fcd0053e3ec3` | `5a65db7f793e` | 2026-12-07 | fix(a11y): delete-account contrast and step button names; finish the session check request |
| `fd911f74e1c9` | `521952ba4fd7` | 2026-12-07 | test: check the owner's dashboard disclosure wording |
| `025603967871` | `deaca19ce005` | 2026-12-08 | docs: record the collapsible navigation's passed code review at 87deeb0 |
| `02fa6ff5caab` | `db3da832f874` | 2026-12-08 | docs(evidence): record the A-09 and A-10 correction |
| `0ac16a815415` | `c22727b1fb3f` | 2026-12-08 | fix(myra): say how to carry on when a call ends for quiet or a background page |
| `1b5895ad92f4` | `15c16a6f765f` | 2026-12-08 | docs: owner device test checklist and private access options |
| `1f7b9bba3ea3` | `614353d77310` | 2026-12-08 | test(ui): bring the outdated interface tests to the approved design |
| `26472e8109ac` | `f967cbbb530a` | 2026-12-08 | docs: record the collapsible navigation correction and its browser results |
| `2b7b0a1f7652` | `9e27c72eaee6` | 2026-12-08 | docs(evidence): record the custody labelling decision |
| `2fad3f392e16` | `bcd3ea3eadac` | 2026-12-08 | test(ui): match the urgent help order, brand link name and dashboard voice entry |
| `36eeb2ecc037` | `ff6763d15957` | 2026-12-08 | test(e2e): count only what Copy sends in the draft approval check |
| `409fb9af8176` | `779bb050bed5` | 2026-12-08 | docs(evidence): record the review of 3e121c1 and correct the quick-exit steps |
| `41ea053136cb` | `e3e28d9de8f4` | 2026-12-08 | docs: record the sidebar correction and the package C timing block |
| `42586a37bf3a` | `f031883f2b4b` | 2026-12-08 | docs(evidence): record the A-11, H-02, END-02 corrections and finding B-08 |
| `425b1c81e322` | `0246a46f29fb` | 2026-12-08 | fix(dashboard): keep the navy navigation to the bottom of the screen |
| `43123a1842e4` | `4d5ef1efb2ff` | 2026-12-08 | fix(myra): tell being held apart from custody of children |
| `457716537be8` | `1498da7b3aff` | 2026-12-08 | fix(child-support): say the notes are not legal advice |
| `4a025b702f2e` | `15ed45f98a77` | 2026-12-08 | feat(support): official referrals for the requested legal topics |
| `4deb8014e719` | `6a4479fda502` | 2026-12-08 | docs(planning): record the owner's 2026-12-08 decisions and deferrals |
| `53303691c1b2` | `a01478d59a58` | 2026-12-08 | docs: record verdicts, the final refinement assessment and owner decisions |
| `546f83097174` | `bfd87c754402` | 2026-12-08 | fix(safety): a past charge no longer hides a stated danger |
| `59e2be64d012` | `d8f37b57cb03` | 2026-12-08 | feat(support): Georgia and Nebraska child support notes from official pages |
| `6b8141520d05` | `2f93146c4440` | 2026-12-08 | fix(safety): set aside only home and eviction wording, never danger to a person |
| `6df7560f57ea` | `80d2b3407c26` | 2026-12-08 | fix(referrals): seven review findings (B-03 to B-07, H-01, END-01) |
| `71189dab4089` | `e2bfc98eb5e5` | 2026-12-08 | docs(evidence): record the bfd87c7 review; package A not accepted (A-09, A-10) |
| `7347424af44f` | `87deeb08cf67` | 2026-12-08 | docs: record the collapsible navigation results before its final review |
| `76fb1dd62370` | `c9521227d852` | 2026-12-08 | fix: police and immigration custody, Nebraska paper applications, unclosed calls |
| `7d6618cad31b` | `df76ba98416f` | 2026-12-08 | fix(referrals): stop guessing what 'custody' means; label the custody pages |
| `807615f0c05b` | `9fc9117e786d` | 2026-12-08 | fix(safety): say what was sent and keep help in view however a call ends |
| `82fc553c6be0` | `3b852cfd24f8` | 2026-12-08 | Merge branch 'verify/package-a-2026-12-08' into feature/package-b-referrals-2026-12-08 |
| `856997b5360a` | `04f1ce1c62f8` | 2026-12-08 | fix(web): re-place the docked Myra when the sidebar finishes moving |
| `8905f2225fb5` | `859e16ccac11` | 2026-12-08 | docs(evidence): record the second review round |
| `8bd0cf03e46d` | `eb2106379f08` | 2026-12-08 | docs: record the collapsible navigation and its browser results |
| `8d6e665fc1d1` | `1fb36d6c2265` | 2026-12-08 | test: counter-examples for browser-drawn focus outlines (expected to fail) |
| `93d2e6b43ae3` | `6afda3208683` | 2026-12-08 | fix(safety): set aside only your own past charge; recognise ordinary threats |
| `98edd9582e0f` | `b8052bb8501b` | 2026-12-08 | docs(evidence): record the seven corrections and the wording pass mark |
| `9a416500c1af` | `529517278d95` | 2026-12-08 | fix(safety): keep the urgent notice true and recognise more present danger |
| `9aa04f2a91b6` | `0d5183b673e5` | 2026-12-08 | fix(web): save the sidebar choice only for a known account, and prepare every sidebar page |
| `9b1e00780986` | `e89a2592032d` | 2026-12-08 | fix(session): read the sign-in reply even when it is a refusal |
| `9c191cc1bcd5` | `e30757eebab4` | 2026-12-08 | fix(web): a late sign-in answer never moves the sidebar choice between accounts |
| `9e8121d49e7d` | `91f230c69ae2` | 2026-12-08 | fix(safety): stop the microphone for urgent written words, keep help after a call, recogni |
| `9e9ef93ec1ad` | `399924fe0eb7` | 2026-12-08 | fix(safety): remove the home and eviction exception from danger recognition |
| `a54bcdb4b45e` | `3e121c10307c` | 2026-12-08 | docs(evidence): record housing help and end-of-call results, with the phrase comparison |
| `a580f758c9ad` | `b149ad95dc72` | 2026-12-08 | merge: package A and the sidebar fix with verified items 1 to 6 |
| `a6beb6fb378d` | `2a3032570649` | 2026-12-08 | docs(process): simple Android test steps for the preview |
| `a92319ed45fe` | `d2f6f1802583` | 2026-12-08 | docs(evidence): record the third review round; package B not accepted |
| `ab901aeb3b4b` | `8020ac43e9fa` | 2026-12-08 | fix(layout): keep the navy column to the end of every page, not only the Dashboard |
| `ac6bac68b2d9` | `aff4936c4fd2` | 2026-12-08 | docs(evidence): record the e2bfc98 review; package B not accepted |
| `b13d7991998a` | `a21441196149` | 2026-12-08 | test(wording): the owner's fixed acceptance list for reading words |
| `c189aaf0c460` | `319f6a869c0c` | 2026-12-08 | docs(evidence): record why a sample document can fail to read |
| `c588f3b3c601` | `63727c84b677` | 2026-12-08 | fix(safety): keep housing help beside urgent help when the words are about a home |
| `cc22bf31057a` | `00ec0282daa5` | 2026-12-08 | Merge branch 'verify/package-a-2026-12-08' into feature/package-b-referrals-2026-12-08 |
| `d6506769cb4c` | `32082851f053` | 2026-12-08 | feat(safety): urgent help on every page, quick exit and live-call safeguards |
| `deaf173c9100` | `51815e380f13` | 2026-12-08 | fix(safety): show focused skip links below the urgent help bar |
| `e5dc3077c555` | `cea5e8207277` | 2026-12-08 | test: hold browser-drawn focus outlines to the same distance, clipping and visibility rule |
| `ec89032bbc97` | `c2b7e805fb5d` | 2026-12-08 | feat(dashboard): navigation that narrows to icons, remembered per account |
| `ecf06cd57adc` | `8f602a7ba4d1` | 2026-12-08 | docs(evidence): record the package C review |
| `f1b44ea3580b` | `498d5e3ebb73` | 2026-12-08 | docs: record three review results; scan the narrowed navigation |
| `fefc6848cb98` | `1d46fcce10ef` | 2026-12-08 | docs(evidence): record the combined review; B and C pass Codex, A not accepted |
| `0ccc723ac40b` | `1372acbb0d0e` | 2026-12-09 | docs(myra): owner steps stage 3 section with exact tour tool JSON and drift tests |
| `12759bd38b35` | `41c1ec0bf17c` | 2026-12-09 | docs(myra): owner steps now describe the 270-second cap (drift test RED then GREEN) |
| `203b51752521` | `aae05632a791` | 2026-12-09 | Merge Phase 1 session reliability |
| `3caf081c2027` | `b8552365eddc` | 2026-12-09 | docs(case-review): build specification, safeguards and API contract |
| `3e75b6bb126a` | `3e90d7d13040` | 2026-12-09 | fix(myra): bind legacy draft/correction proposals to their document |
| `47a4521a45b0` | `106ed0fdbba3` | 2026-12-09 | feat(case-review-web): correction rules, deterministic case Q&A and report approval gate |
| `5a702cb00196` | `57ab336a5145` | 2026-12-09 | test(web): give one sign-out wait a load-tolerant ceiling (assertion unchanged) |
| `5f9c1959018e` | `eb0f291a8141` | 2026-12-09 | feat(anam): raise session cap to 270 s server-side, grant carries cap, restart cooldown |
| `6027fb5a6143` | `bad6b8ad86b9` | 2026-12-09 | Merge Phase 2 stage 1 assistance framework |
| `63ab82ac28a4` | `d86bf4eab87e` | 2026-12-09 | docs: record live-Myra phase 1 (session reliability) builder evidence |
| `7643c8742e61` | `3e7b621aa9be` | 2026-12-09 | docs(evidence): stage 3 verification results |
| `7a55c527614d` | `a7820e180b92` | 2026-12-09 | fix(anam): keep the session-cap constant in a leaf module |
| `80855c612743` | `7388e6365cdd` | 2026-12-09 | docs(myra): stage 2 builder evidence |
| `8695ad6dcf72` | `e6b734e82a12` | 2026-12-09 | feat(case-review-web): typed Case Review API client, fictional fixture and fake API |
| `917b0c86798f` | `3fb59f8485d4` | 2026-12-09 | docs: draft December 17 rehearsal script and fallbacks |
| `933738895c2f` | `8bdd520edca5` | 2026-12-09 | feat(case-review-web): Case Review screen with timeline, concerns, report approval and cas |
| `9986e089f88c` | `71fcd2c0b645` | 2026-12-09 | feat(myra): written-guide driver for the tour and assisted pages, mounted in the companion |
| `a37a5d3de989` | `7c6d6573eed7` | 2026-12-09 | feat(myra): website-assistance framework (stage 1) with verified results |
| `a8714b9dac4b` | `dc2150e35f5f` | 2026-12-09 | docs: record owner decision B-08 (option 1) and the minor inconsistency |
| `aa664838c2db` | `795bdef48cb0` | 2026-12-09 | feat(myra): open asked-for pages without a card while guidance is on; add stage 1 evidence |
| `af7bd844a08f` | `a2f686ce3cb1` | 2026-12-09 | feat(myra): 4:30 conversation limit with 4:00 warning and person-started Continue |
| `b086becbfae3` | `9f896146c5ec` | 2026-12-09 | feat(myra): stage 2 assist modules (document types, field fill/save, walkthrough engine, t |
| `b22ab75c70f8` | `a3f33eb9efc4` | 2026-12-09 | fix(anam): require a signed-in account before a live token is minted |
| `b39ab053a344` | `8bbcccdf0e84` | 2026-12-09 | Merge Phase 3 onboarding and presence |
| `b9a68ae58c58` | `633e28b1b447` | 2026-12-09 | fix(safety): second-review corrections (restore timing, sign-in change, withheld words, re |
| `c088b5e5a356` | `b58b7c5c76a2` | 2026-12-09 | feat(myra): website tour framework, tour tools and live-panel wiring (stage 3, WIP) |
| `cbc8cdd5370b` | `67ee23388427` | 2026-12-09 | fix(documents): wait when the server is busy and ask it to redo a timed-out read |
| `ce7dce9e4d3e` | `3ac5f8dd960c` | 2026-12-09 | docs: record fourth review (Codex PASS, Claude PASS) and new limitations |
| `cf4a525df101` | `2db7d0a51c6e` | 2026-12-09 | docs: record live Myra phase 3 presence evidence |
| `d085ff98b64b` | `0f71f05e394a` | 2026-12-09 | fix(myra): bind field cards to their document; read legacy draft/correction proposals back |
| `d2a45366df0e` | `a8ac8785df9f` | 2026-12-09 | feat(copy): Find Legal Help and welcoming Myra availability wording (EN/ES) |
| `d8b418dff9a5` | `825dec1fe452` | 2026-12-09 | fix(safety): keep a call that would not close across a page restore, clear urgent help at  |
| `e046ad71fe5a` | `eb5d94d5e1cc` | 2026-12-09 | test(e2e): real-browser coverage of the Myra introduction; sign-in page offers no live Myr |
| `e0a6e1444274` | `e709dc25e4c6` | 2026-12-09 | feat(myra): first-visit introduction, sign-in presence rule and CSS-only idle presence |
| `e27de8ac3832` | `282c8f86c869` | 2026-12-09 | fix(safety): stop an abandoned live-call start whenever it finally settles |
| `eecb39c4750e` | `7ea6987f112f` | 2026-12-09 | docs(evidence): stage 3 tour builder evidence |
| `eeef52a1d156` | `9d3543bc8e45` | 2026-12-09 | Merge Phase 2 stage 2 documents, forms and walkthroughs |
| `f1e5dba744fc` | `85c68a20b8e6` | 2026-12-09 | test(e2e): start specs as accounts that already chose in the Myra introduction |
| `fb84ad9dc71d` | `0a9bf0b17dc3` | 2026-12-09 | fix(myra): name the connected document in the page marker; record Case Review decisions |
| `fc24f6900055` | `732a686cf450` | 2026-12-09 | fix(myra): check urgent words in the Myra page question box |
| `fe79b58ae6dd` | `178224e28b3a` | 2026-12-09 | Merge Phase 2 stage 3 tour and local guide driver |
| `ff28e6f6c51a` | `57219fb09306` | 2026-12-09 | feat(myra): wire stage 2 into the live panel (cards, walkthrough bar, page awareness) |
| `00e03bbc4827` | `399ed52bd41c` | 2026-12-10 | fix(myra): recognise rap sheet; keep the eligibility refusal beside listed places (MYRA-01 |
| `02296de0eb9a` | `5983f18103b2` | 2026-12-10 | fix(myra): allow-list what may surround a record mention before the guide answers (MYRA-01 |
| `06551915f442` | `e87ba876410b` | 2026-12-10 | fix(privacy,myra): say what guidance sends the live avatar; hints for dashboard pages |
| `12feb04f33e2` | `99fa28fcae76` | 2026-12-10 | fix(myra): list places when something is asked about a record; guide only when it is the c |
| `199b8cdcc7d9` | `a93ed791ad1f` | 2026-12-10 | fix(case-review): address independent review round 1 (CR-01..CR-04) |
| `1ba46182a96c` | `44f341578669` | 2026-12-10 | fix(myra): list every topic asked about; add record places for conviction, arrest, charge  |
| `1bd45295f299` | `6eb5689e0bd6` | 2026-12-10 | test(case-review-web): Playwright specs for Case Review (written, not run) |
| `230280f7e43c` | `2821a9e5e4e4` | 2026-12-10 | fix(case-review): refuse hidden characters and text the PDF cannot print (CR-05, CR-06) |
| `25a56b1e0a04` | `69f39fdb37d0` | 2026-12-10 | test(web): draft words are added to saved text now that the box starts empty |
| `2b8b270dcd3c` | `0bcfc55562f0` | 2026-12-10 | test(web): fix draft fixture type (REG-01, found by Codex review) |
| `2b9d2ae18da2` | `ea6aee3fca50` | 2026-12-10 | fix(myra): allow-list the whole sentence before a record mention reaches the work guide (M |
| `2cd533605964` | `9bf42a7ca423` | 2026-12-10 | fix(privacy): list action results, case report status and the continuation note (PRIVACY-0 |
| `2d065459d736` | `7b28e7091007` | 2026-12-10 | docs(case-review): owner testing guide draft |
| `33ef4521e445` | `5242242ea3d0` | 2026-12-10 | Merge branch 'feature/live-myra-improvements-2026-12-09' into feature/case-review-2026-12- |
| `35d45cd49997` | `258d1ebd94e9` | 2026-12-10 | docs(case-review): record review rounds 1-5 and corrections (append-only addendum) |
| `4da8e4a43e58` | `2eb9d5b51cab` | 2026-12-10 | docs(myra): record the independent review outcome |
| `56dcb58315a2` | `cafd3f079d9f` | 2026-12-10 | fix(build): split third-party code into its own chunk so Windows minified builds succeed |
| `59e3ca74091d` | `3e9b49fb5ebb` | 2026-12-10 | fix(case-review): make the sideways-scrolling documents table keyboard reachable; verify P |
| `5e39aa49186e` | `9404165817ab` | 2026-12-10 | fix(case-review): refuse separator-variant ID numbers and unprintable long words; scan wor |
| `668b239b2794` | `7f3dcf4787e3` | 2026-12-10 | fix(anam): add provider use to app starts; count starts just before verification (TA-04, T |
| `678763a3de58` | `96f8f5b0674f` | 2026-12-10 | fix(myra): keep the Spanish status clear of the close button (CR-15) |
| `7056391dfbec` | `442c3954e8b1` | 2026-12-10 | fix(anam): never release a start; reject unbelievable session ends (TA-01 to TA-03) |
| `775c797e5bd7` | `86f39bd9b5a5` | 2026-12-10 | fix(case-review): opaque concern ids; one no-source sentence per concern (CR-12, CR-13) |
| `7bfdc7647aa3` | `0192c9811dd4` | 2026-12-10 | feat(anam): temporary owner testing allowance with protected demo reserve |
| `7c8ef7fa24f4` | `ce71014c772b` | 2026-12-10 | fix(case-review): make the web client read the server's real replies and send the session  |
| `83da9235bce9` | `83946bc8ef5d` | 2026-12-10 | fix(case-review): write character ranges as escapes in the correction rules |
| `897ea7777463` | `ea40212ddb78` | 2026-12-10 | fix(case-review): write hidden-character ranges as escapes, not raw characters |
| `8b46908252d3` | `4cdf0c1c35a5` | 2026-12-10 | test(case-review): restore the wording safety tests overwritten in b-series CR-14 (VERIFY- |
| `8dbebaed01ee` | `94c466491ca2` | 2026-12-10 | feat(case-review-web): dashboard route, Document Assistance link and Myra Case Review tool |
| `8f582d8848e6` | `f81edd2dfd43` | 2026-12-10 | docs: allowance activation and independent review results |
| `9d006e243aee` | `ee3ecb352ba1` | 2026-12-10 | fix(myra): guide work trouble in both languages; restart page steps on a new page (MYRA-01 |
| `a7241eda0542` | `a9c497f821f9` | 2026-12-10 | fix(case-review): say an empty column is not recorded, not 'not found' (CR-14) |
| `a977e9c8e23e` | `c16a84624999` | 2026-12-10 | feat(case-review-web): owner steps for the Case Review Myra tools |
| `b275976eb91d` | `f8441fe90f54` | 2026-12-10 | docs(myra): audit after-state |
| `b820171e0697` | `f343844c27fb` | 2026-12-10 | fix(myra): let the minimised companion's status text wrap instead of running out of its bo |
| `bbe22a517407` | `ad2dbc33314a` | 2026-12-10 | fix(case-review): one canonical spacing for stored, previewed, digested and printed text ( |
| `c596e5699325` | `11847163f892` | 2026-12-10 | docs(myra): record the persona's added tools and instructions |
| `cb8485ae61ba` | `4c3838f851d7` | 2026-12-10 | fix(myra): show the work steps and the record places together instead of choosing between  |
| `ccbabafd54ab` | `b20fda80a544` | 2026-12-10 | feat(case-review): server module, fictional pack, rules, corrections, report and routes |
| `cdddb286ae82` | `806748e8eb27` | 2026-12-10 | docs: owner decision register, overnight Case Review verification status |
| `cdfbcfc080a6` | `9ad7806e0eaa` | 2026-12-10 | fix(web): approved dashboard layout, steady draft editor, clearer draft letter |
| `ceea9627c8be` | `090863276018` | 2026-12-10 | feat(myra): keep the guide's next step on the page itself |
| `cfcda2d0e084` | `a0ba3bbc4688` | 2026-12-10 | fix(myra): guide only for a single causal mention of a record; otherwise list places (MYRA |
| `d9ebcc89a27f` | `3d7b16ca0596` | 2026-12-10 | fix(anam): refuse starts when usage cannot be established; keep the verified ceiling after |
| `dcc7046f04ba` | `01a85386d9c0` | 2026-12-10 | fix(myra): apply the record rule to every work message, not only ones recognised as asking |
| `e16da2111f4b` | `026654e110e3` | 2026-12-10 | feat(myra): written assistant guides three multi-step goals (EN/ES) across pages |
| `eb58710554b0` | `b7c0f7cc7a61` | 2026-12-10 | Merge branch 'feature/case-review-web-2026-12-09' into feature/case-review-2026-12-09 |
| `f704a55ac40f` | `234768ddbe4f` | 2026-12-10 | feat(case-review-web): evidence record for the Case Review web build |
| `0fc115299f77` | `2c2e44ef4ce9` | 2026-12-11 | fix(web): tours reach hidden section links on phones; header link name includes its visibl |
| `1373781eb376` | `a3dd08203d48` | 2026-12-11 | fix(myra): hold a tour stop that was still opening when a card appeared (OVN-01); update t |
| `161731005c46` | `5a1aaf7f9bc8` | 2026-12-11 | docs: current live Myra privacy wording, collected for owner approval |
| `1cac86d4dd0c` | `2bc7cf7a27b9` | 2026-12-11 | fix(myra): screen the two older draft proposals like other fields; name the field on the c |
| `2508f0660f15` | `3d064f21ae6a` | 2026-12-11 | docs: report addendum, preview restarted |
| `3dfddbeff75a` | `9af99b064bf4` | 2026-12-11 | fix(myra): a tour waits while a confirmation card is on screen |
| `64892da1fee9` | `0a88f33c0602` | 2026-12-11 | docs: tool inventory and outstanding-items register (December 11) |
| `655222776843` | `ee1918294a05` | 2026-12-11 | docs: morning report, December 11 |
| `75a999f803a2` | `47440db0984e` | 2026-12-11 | fix(myra): one confirmation card at a time; mark Myra's captions in the selected language |
| `becbc706b300` | `4196422bfc4b` | 2026-12-11 | docs: record the owner's approval of the live Myra privacy wording |
| `bfd046cc3821` | `1402edc87076` | 2026-12-11 | docs: review passed at a3dd082 and preview updated |
| `d7cc087446ba` | `617b1f8ce317` | 2026-12-11 | fix(myra): pressing a card button or Next step counts as activity for the quiet-call limit |
| `e08c0868069f` | `039711b7524c` | 2026-12-11 | test(e2e-ui): expect the approved 'Find Legal Help' heading |
| `e6362fd8473b` | `bb66c55c52c1` | 2026-12-11 | test(e2e): every main page holds at 320 px and keeps still with reduced motion, EN and ES |
| `feb0dd00cc76` | `d016f490a076` | 2026-12-11 | fix(web): draw the newest guide question above the places list; visible focus on the docke |
| `841dbb5b9e25` | `f0cbba6ba90d` | 2026-12-12 | feat(anam): record why a live session request was refused |
| `05349bb7ac87` | `661958a60a83` | 2026-12-13 | fix(myra): address Codex review of 559f5c1 |
| `074eb3521bdf` | `43723f3447a4` | 2026-12-13 | preserve: uncommitted state of PSC-Verify-OptionA-60f0d81 at 2026-12-13T19:46:36-05:00 (in |
| `249283125338` | `cae17fce6e5b` | 2026-12-13 | docs: record the owner's approved dashboard layout |
| `2a6107e61a48` | `8e66bb883be4` | 2026-12-13 | preserve: uncommitted state of PSC-LiveMyra-e2e at 2026-12-13T19:45:39-05:00 (inventory sn |
| `2a6a2fa7bada` | `559f5c16511b` | 2026-12-13 | fix(myra): owner live-test corrections — navigation, corner window, end-of-call |
| `2e87d55c585b` | `13156d21a1b4` | 2026-12-13 | preserve: uncommitted state of PSC-CaseReview-2026-12-09 at 2026-12-13T19:43:51-05:00 (inv |
| `3b82f065ba86` | `b75e3e6f4f16` | 2026-12-13 | fix(anam): log only the status of a refused session request (F1) |
| `3fe1783bad48` | `0feac65346b4` | 2026-12-13 | chore(e1-s4): remove builder sandbox workarounds from the Google sign-in commit |
| `483cdb6032c7` | `1a204350e357` | 2026-12-13 | docs: integration branch inventory, rollback points and plan |
| `4bc25f3580e0` | `47a74f099375` | 2026-12-13 | fix(myra): verified microphone setup before live Myra; show real mic errors |
| `58093f025725` | `8ae5b3adfd8c` | 2026-12-13 | fix(myra): address Codex re-verification of 661958a |
| `5937772a032e` | `14845e2f6520` | 2026-12-13 | docs(planning): record December 13 capstone directives and workstream status |
| `598bfd68086f` | `d9c40f0103b0` | 2026-12-13 | docs(planning): record FW-1 and pre-call card approvals (CD-11, CD-12) |
| `60e253b9b08d` | `459fe534393a` | 2026-12-13 | docs: MVP readiness review and Google sign-in handoff (review only) |
| `6bd110764146` | `537d35294d7f` | 2026-12-13 | docs(planning): record the whole pre-call experience directive (CD-13) |
| `7680b77930e3` | `7a80efc70a5d` | 2026-12-13 | preserve: uncommitted state of PSC-Verify-Integration-46a8022 at 2026-12-13T19:46:18-05:00 |
| `807b158ea82a` | `a0cc7606679d` | 2026-12-13 | docs(evidence): clean-copy runs for 559f5c1 and 661958a; Codex re-verification blocked by  |
| `878b00525627` | `46f31c7e30b6` | 2026-12-13 | fix(myra): stop the SDK after a remote close (B1) |
| `9985e7cce830` | `6f0b9e626c69` | 2026-12-13 | docs(e1-s4): addendum on removed sandbox workarounds and re-run |
| `a92843a26a51` | `16293f219168` | 2026-12-13 | wip: snapshot of DeepSeek's UX-1 working tree at 18:58 (uncommitted, verification still ru |
| `ab2b79187168` | `7cc57c41503d` | 2026-12-13 | feat(myra): simplify the panel for accessibility (owner directive 2026-12-13) |
| `ac6c81581477` | `b15d4b64ce17` | 2026-12-13 | feat(auth): Google sign-in (E1-S4, owner directive 2026-12-13) |
| `b5ee4dda2d04` | `8839c6567e34` | 2026-12-13 | docs: owner review for live Myra capstone readiness (persona, consent wording, acceptance  |
| `ba34795e8517` | `2ed0e7710bc9` | 2026-12-13 | feat(anam): remove app-side live usage limits (owner directive 2026-12-13) |
| `ca6b838efcd1` | `3faa7c6fac61` | 2026-12-13 | fix(myra): stop the SDK after a remote close (B1) |
| `dcd8b9476ae0` | `6cc7d828b6d0` | 2026-12-13 | docs(evidence): Codex PASS on 8ae5b3a |
| `de8d46c49956` | `7a60e3a20487` | 2026-12-13 | preserve: uncommitted state of PSC-Verify-Backend-3ba2e90 at 2026-12-13T19:46:12-05:00 (in |
| `ea3db7b66d7f` | `ad7d550b6d6b` | 2026-12-13 | docs(planning): record Anam minutes and overage approval (CD-10) |
| `ec8ee6fa149d` | `8ec2626ed531` | 2026-12-13 | merge: checkpoint A — B1 remote-close teardown (46f31c7) and app-side limit removal (2ed |
| `f96858ab75dd` | `3964ae6983b8` | 2026-12-13 | preserve: uncommitted state of PSC-Check-2026-12-08 at 2026-12-13T19:43:56-05:00 (inventor |

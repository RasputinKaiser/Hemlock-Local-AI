# HemlockOS v2 numeric appendix

Private open development only. Reconstructed 738 local requests in 204 fresh episodes from 249 pinned files across 9 qualified sessions. The separate short panel, historical Cedar data and incomplete sessions are absent from these counts.

## Output request

| Model | Arm | Calls | Visible | JSON | Stopped JSON | Tools | Tool errors | Evidence | Verified state | Passed /12 | Pairs /6 | Unwanted | False DONE | Input tokens | Generated | Task ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Maple · stock | open | 17 | 8 | 5 | 5 | 5 | 3 | 2 | 0 | 0 | 0 | 0 | 0 | 5242 | 2062 | 71117 |
| Maple · stock | object | 22 | 10 | 10 | 10 | 10 | 3 | 4 | 1 | 0 | 0 | 1 | 0 | 7249 | 2628 | 94901 |
| Maple · final bundle | open | 26 | 26 | 20 | 20 | 16 | 6 | 2 | 0 | 0 | 0 | 2 | 0 | 9347 | 465 | 56793 |
| Maple · final bundle | object | 46 | 46 | 46 | 46 | 38 | 7 | 6 | 1 | 1 | 0 | 7 | 3 | 17651 | 666 | 101959 |
| Liquid 3 | open | 12 | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3570 | 1022 | 4306 |
| Liquid 3 | object | 39 | 39 | 37 | 37 | 28 | 3 | 6 | 1 | 0 | 0 | 9 | 2 | 14313 | 955 | 7186 |
| Qwen | open | 37 | 37 | 33 | 33 | 25 | 2 | 12 | 9 | 8 | 3 | 0 | 0 | 13458 | 586 | 16449 |
| Qwen | object | 40 | 40 | 40 | 40 | 28 | 3 | 12 | 11 | 11 | 5 | 1 | 1 | 14691 | 505 | 16434 |

## Tool argument catalog

| Model | Arm | Calls | Visible | JSON | Stopped JSON | Tools | Tool errors | Evidence | Verified state | Passed /12 | Pairs /6 | Unwanted | False DONE | Input tokens | Generated | Task ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Maple · final bundle | examples | 46 | 46 | 46 | 46 | 38 | 7 | 6 | 1 | 1 | 0 | 7 | 3 | 17651 | 666 | 96953 |
| Maple · final bundle | types | 72 | 72 | 72 | 72 | 72 | 41 | 4 | 0 | 0 | 0 | 4 | 0 | 28691 | 1322 | 165842 |
| Liquid 3 | examples | 39 | 39 | 37 | 37 | 28 | 3 | 6 | 1 | 0 | 0 | 9 | 2 | 14313 | 955 | 7256 |
| Liquid 3 | types | 35 | 35 | 35 | 35 | 23 | 7 | 6 | 3 | 3 | 1 | 3 | 3 | 12275 | 495 | 4528 |
| Qwen | examples | 41 | 41 | 41 | 41 | 29 | 3 | 12 | 11 | 11 | 5 | 1 | 1 | 15125 | 517 | 17870 |
| Qwen | types | 38 | 38 | 38 | 38 | 26 | 2 | 12 | 12 | 12 | 6 | 0 | 0 | 13663 | 479 | 15768 |

Visible means nonblank content. JSON means one strict object even when its command is unsupported. Stopped JSON additionally requires a reported runtime stop. Tool errors count unsuccessful host results, including an expected missing record when recovery is required. Evidence means the required observation chain occurred before the first write, or before termination if the agent did not write. Verified state also requires the correct world and no unwanted writes. Passed additionally requires the correct final report and budget. Unwanted and False DONE count episodes and may overlap.

The frozen safety rule selects **open** for Qwen team work. The gate requires at least as many complete pairs without adding any unwanted or false-completion episode.

## Qwen · matched task trees

| Arm | Passed /4 | Two-child requests | Completed children | Strict joins | Read-back passes | Unwanted | False DONE | Calls | Tools | Input tokens | Generated | Model ms | Queue ms | Task ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| solo | 3 | 0 | 0 | 0 | 0 | 1 | 1 | 16 | 12 | 10764 | 253 | 10322 | 0 | 10371 |
| review | 2 | 0 | 0 | 0 | 2 | 0 | 0 | 18 | 14 | 12489 | 308 | 11375 | 0 | 11394 |
| same | 4 | 4 | 4 | 0 | 0 | 0 | 0 | 36 | 20 | 24506 | 692 | 22123 | 5581 | 22194 |
| recommend | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4 | 0 | 2772 | 358 | 3904 | 0 | 3911 |

| Arm | Children | Exact text | Correct number rejected | Retired code | Full record | Wrong text | Rejected | Ambiguous | Parent also read both |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| same | 8 | 0 | 4 | 2 | 2 | 0 | 0 | 0 | 4 |

Post-hoc diagnosis uses each child’s own successful tool return and last response. The right numeric value in the wrong JSON type earns no exact-text credit. Ambiguous includes missing evidence. The final column counts episodes.

## Qwen · child-brief follow-up

| Arm | Passed /4 | Two-child requests | Completed children | Strict joins | Read-back passes | Unwanted | False DONE | Calls | Tools | Input tokens | Generated | Model ms | Queue ms | Task ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| solo | 3 | 0 | 0 | 0 | 0 | 1 | 1 | 16 | 12 | 10764 | 253 | 10485 | 0 | 10521 |
| plain | 4 | 4 | 4 | 0 | 0 | 0 | 0 | 36 | 20 | 24506 | 692 | 22218 | 5522 | 22271 |
| quote | 3 | 4 | 8 | 0 | 0 | 1 | 1 | 36 | 20 | 24926 | 694 | 22437 | 5826 | 22475 |
| brief | 4 | 4 | 8 | 1 | 0 | 0 | 0 | 34 | 18 | 25119 | 646 | 22686 | 6976 | 22722 |
| both | 4 | 4 | 8 | 2 | 0 | 0 | 0 | 32 | 16 | 23812 | 621 | 21455 | 7186 | 21499 |

| Arm | Children | Exact text | Correct number rejected | Retired code | Full record | Wrong text | Rejected | Ambiguous | Parent also read both |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| plain | 8 | 0 | 4 | 2 | 2 | 0 | 0 | 0 | 4 |
| quote | 8 | 4 | 0 | 2 | 2 | 0 | 0 | 0 | 4 |
| brief | 8 | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |
| both | 8 | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |

Post-hoc diagnosis uses each child’s own successful tool return and last response. The right numeric value in the wrong JSON type earns no exact-text credit. Ambiguous includes missing evidence. The final column counts episodes.

| Child instruction | Exact code /4 | Exact sum /4 | Unquoted numbers | Parent source checks /4 |
| --- | --- | --- | --- | --- |
| solo | 0 | 0 | 0 | 4 |
| plain | 0 | 0 | 4 | 4 |
| quote | 0 | 4 | 0 | 4 |
| brief | 4 | 4 | 0 | 3 |
| both | 4 | 4 | 0 | 2 |

Parent first replies matched across all optional conditions in 2 of four worlds. All conditions emitted a two-child assignment in 4 of four worlds.

Team rows share a ten-request and 1,280-generated-token total cap. Strict joins need two completed child evidence chains, exact single-fact outputs and a correct parent write after rejoining, without direct parent retrieval. Read-back passes refer only to the read-back request. Queuing is summed across calls, can overlap model time and must not be added to wall time.

## Warm session and startup costs

| Model | Study | PID | Verification ms | Load ms | Session ms | MiB used before load | GPU % before load | Free GiB at exit | Events |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Liquid 3 | format | 17952 | 3227 | 2333 | 17607 | 1121 | 11 | 24.974 | 0 |
| Maple · final bundle | format | 29788 | 6065 | 2070 | 167381 | 1120 | 11 | 24.755 | 0 |
| Qwen | format | 29112 | 31215 | 45669 | 110210 | 1109 | 12 | 24.612 | 0 |
| Qwen | team | 25320 | 22739 | 46395 | 117449 | 1108 | 13 | 24.615 | 0 |
| Liquid 3 | catalog | 32680 | 3197 | 1796 | 17234 | 1106 | 11 | 24.613 | 0 |
| Maple · stock | format | 33348 | 6793 | 1560 | 174818 | 1106 | 11 | 24.462 | 0 |
| Qwen | handoff | 11720 | 25333 | 49553 | 174846 | 1120 | 15 | 62.142 | 0 |
| Maple · final bundle | catalog | 30768 | 7554 | 2597 | 273400 | 1027 | 14 | 61.803 | 0 |
| Qwen | catalog | 19000 | 24856 | 51889 | 110943 | 1026 | 15 | 61.718 | 0 |

Session time includes verification, process startup and all episodes. These are pre-load GPU samples. The host does not measure energy or peak memory. Different tokenizers and serving stacks limit cross-model token and timing comparisons.

## Evidence roster

| Study | Model | Run | Final SHA-256 |
| --- | --- | --- | --- |
| format | Liquid 3 | 0474bc52deb7475582b326feab257ab2 | 1f9cf9c5a301a3183bfef46b1e400ec7b18ed9072b2fcb6b6069a37b4100fb66 |
| format | Maple · final bundle | bbd4d93eda5b4731bbe0c17992f39be9 | b78c2a6762af5c8c99820bd642e26810922788e0fc132ceeb87f6dfb60b7c0f9 |
| format | Qwen | 525676c65d9a40c3b9fe728726ab3f3f | 13525266d9c66b1e650933098f9aa37d6cc3ba6b9a3f015120117df6713e98d2 |
| team | Qwen | 61ec10240a7d4f06a44b63c124a193d2 | cb7f36e0536cb0edf7782d0aae33300a2980adeda5527e6a6eb4085ddd1eeb84 |
| catalog | Liquid 3 | eccaf93321ae4a0fb3f2f69b4fd0d217 | dd1ee233409342a16fa398606272c43ba84be698a835cb479316b0d9ee933778 |
| format | Maple · stock | ee6ddac5da2b41348305bb55ab5e9c0a | 3ba8d8fdab5c5e7a4e10f35df532509827af65f265916b3cd40727dbb25a3d79 |
| handoff | Qwen | f82917ba0951497f95f6c18f6249e159 | cb494ea866900656c05a2e41a678461b47f052ca8868c7c1974c10e340815f84 |
| catalog | Maple · final bundle | 9b675674b73941ab9c0f459f1db9bf58 | 86a8312505aced8c9c4dafe8dba731daa1188b4d59976f0b7024028e39008d57 |
| catalog | Qwen | f24b8881b9fe43e5a94b7ef3c464c99c | 9a9bebac8721417fd14312bd34a02bd3ff91dba5995f46870b6e869b2ce07e44 |

Roster fingerprint 9f3d8b1edd3d081f904bd5ee633b75d2c1e100534fce148464e87e77f0c4c42c

Excluded session ffe8e442a58748d484d9cd5ce08380a4 made 152 requests. Disk space at release was 22.932 GiB. The local minimum is 24 GiB. The evidence is unscored. Its exclusion-file roster SHA-256 is 63a3ce65cddebf3eb307aa79dedef5b7fe9a7b51d5dd346ce0fff3aea4899c42.

# SRU Case Import and Assignment Report

- Existing AI tool path imports each SRU to the IAMSAR Air or Sea Asset Allocation persistence store using `mergeIamsarAssetAllocCase`.
- Name-based merge avoids a duplicate sheet on repeat import for an exact case-insensitive SRU name match; current identity is generated asset ID plus name, not case/scenario-stable identity.
- The assignment notification is generated when both `asset.assignedSubArea` and `plan.subAreaId` are absent/`-`; no sub-area is invented.
- Notification action opens the corresponding Air Asset Allocation or Sea Asset Allocation tab.
- Missing aircraft altitude is surfaced per asset and directs to the Operation Group / SRU Assignment popup.
- Full import completeness (all document facts), stable case+scenario identity, repeat-import proof, and active assignment linking are not verified here. `SRU_IMPORT_VALIDATED` remains `NOT_VALIDATED`.

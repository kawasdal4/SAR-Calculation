# AI Search Object Source of Truth Report

- Existing authoritative selection UI: `IamsarSearchObjectCard` in the AI Assistant conversation.
- Proposal is not applied until a user confirms it.
- Confirmation emits IAMSAR field update for `id.searchObject`, shared by IAMSAR worksheet form headers and used by sweep-width lookup classifiers.
- The Keputusan IAMSAR hub now generates one actionable item when that shared value is absent and offers a direct action to open AI Assistant.
- A confirmed non-empty value does not create this notification.
- Existing AI card history/provenance is conversation-level; this implementation does not add a durable case/scenario object registry or automatic downstream stale markers. Change propagation beyond existing form/store listeners is `NOT_VALIDATED`.

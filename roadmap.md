- [x] Wallet-history 403: verify saved wallet before requesting history, show account/link/provider errors without logging a page-breaking error or inventing empty activity; enhanced history and lookup stay Mainnet-only. Protected server permissions unchanged.
- [x] Fix preview worker update errors and browser memo encoding for deploy/upload payments; eleven tests and browser deploy-memo, stale-worker cleanup and simulated funding-sign/broadcast checks pass. Real paid deployment still needs wallet approval.
- [x] Large launches: one up-front storage payment with serialized top-ups (Arweave) and paced, retried, resumable image pinning with memory-safe encoding (IPFS); 11 new tests, a live Devnet run with an empty throwaway wallet and a browser encoding check pass. A real 1,000+ item launch with a funded wallet is still unverified.
- [x] Retest Devnet upload funding: wallet balance is checked before the wallet prompt, declined requests and Testnet are explained, test uploads return working links; 11 tests plus a live Devnet run with an empty throwaway wallet.
- [x] Retest Solana Testnet upload funding with a throwaway wallet: paid uploads stop with the Devnet guidance before message or transaction signing, and a free 1 KiB upload signed once and returned a working storage link. The Testnet RPC faucet is closed, so no funded payment was attempted.
- [ ] Verify a paid Devnet upload end to end: the Devnet faucet is closed to scripts; needs a wallet holding Devnet SOL and a real approval.

# Task Roadmap

- [x] Collection page banners use ordinary account-folder Cloud uploads with no wallet or SOL funding; failed uploads stop saving instead of silently keeping the old banner. Three regression tests pass.
- [ ] Verify a banner save in the live collection editor: the available account is redirected to Wait Room without a connected wallet; requires the owner's wallet connection to open the editor.

- [x] Fix Project monitoring balance gating: unavailable SOL balances no longer become zero in collection mints, bundle buys, limited mints or wallet sends; protected lookup unchanged. Three logic tests and browser mint-card checks pass. Full signed purchases still require wallet approval.

- [x] Compare marketplace Devnet with Mainnet: read-only chain simulations exposed frozen assets and empty payout wallets; quote prechecks added, provider origin corrected across all paths. Unit checks pass.
- [ ] Complete a signed Devnet marketplace sale and read back buyer ownership: needs funded delivery/fee wallets, a transferable Devnet NFT and seller/buyer wallet approval. Solana Testnet lacks the executable Core program; use Devnet.

- [x] Remove React image-priority warnings and isolate account context from provider hot updates; regression test passes, signed-in Wait Room and account screen render at 595×715 without errors, including after a provider hot update.

- [x] Fix Irys funding wallet compatibility and pass the active Solana provider through all upload paths; six adapter checks and eleven wallet integration checks pass, browser signing/broadcast check succeeds, preview compiles, and independent review is clean. Real paid upload still requires wallet approval and SOL.

- [x] Correct Solana test-network wallet balances: protected native SOL lookup, both SPL programs, and cluster-specific display; 15 test groups pass and a temporary admin's signature-linked wallet reads both Testnet and Devnet successfully. Existing requesting account has no saved wallet, so its real-wallet balance remains unverified.

- [x] Restore admin Solana Devnet/Testnet selection without reloads; exact Reown IDs and distinct Testnet RPC stay synchronized, strict switching rejects failures/no-ops, and members remain mainnet-only. Twelve test groups pass; requesting-user admin selection verified at 390×844, 595×715 and desktop, guest controls hidden. Real connected-wallet switching still needs a browser wallet.

- [x] Fix SPL token balances through authenticated wallet-bound lookup, remove expired RPC, and verify fallback/error handling; 17 tests pass, build OK, and a signed-in synthetic wallet approval/readback succeeds against the deployed service. Real browser-wallet connection remains unverified.

- [x] Enable admin-only Solana Devnet marketplace listing, quote, payment verification and delivery; test listings and sales stay separate from real ones. Seven new tests and five related access tests pass; deployed service config returns 200, invalid input 400 and unsigned quote 401.
- [x] Devnet marketplace check: mints now save the asset address needed for listing, quotes stop a buyer when the delivery wallet has no SOL, and test listings are labelled.
- [ ] Verify real-wallet Solana Devnet marketplace buying and delivery: waits on Devnet SOL in the admin wallet and the marketplace delivery wallet (both hold 0), plus a second wallet to buy (a seller cannot buy their own listing).

- [x] Resize mobile waitroom chat clear of bottom navigation and add a basic emoji picker; 390×844, 595×571 and desktop browser checks confirm navigation clearance, emoji insertion and no runtime errors.

- [x] Add official Solana wallet guide and signature-verified inline waitroom profile setup; phone/desktop guide checked, 22 tests pass, live synthetic Solana signature confirms saved readback, rejection and non-overwriting retry. Real wallet approval remains the existing separate verification task.

- [x] Replace whitelist pass and registration preview with the uploaded lake artwork and original frog; desktop/mobile preview and isolated PNG export verified, seven eligibility/analytics tests pass. Real-wallet onboarding remains the existing separate verification task.

- [x] Goal metric: count NFTs minted into collectors' wallets at the confirmed-mint point on Solana, Monad and ApeChain; 14 event definitions validated.
- [ ] See a real mint counted: needs a real wallet mint on the published site (mints are locked for visitors while limited access is on).

- [x] Track email sign-ups, sign-ins, failures, password resets and wallet linking (whitelist completion already tracked); 13 event definitions validated and the sign-in, failure and reset events seen firing in a browser check.
- [x] Password reset: request from the sign-in screen, set a new password from the emailed link, clear message for expired links; saving a new password and signing in with it verified with a temporary account.
- [ ] Confirm the reset email arrives and its link opens the reset page: needs a real inbox on the published site.

- [x] Fix preview startup crashes (missing Node process details, dev service-worker loader, Arweave import); the waitroom now renders with no page errors and 57 tests pass.

- [x] Add profile settings for display name and avatar using partial updates to the existing authenticated profile; 13 checks pass and a temporary signed-in account verified avatar upload, saved readback, and preservation of all other returned fields.
- [ ] Verify profile settings saving through the browser: preview startup is fixed; still needs a signed-in account, now available through email sign-in; direct authenticated persistence checks passed, but page rendering could not be verified.

- [x] Email and password accounts with Reown for wallets: sign-in, sign-up, password reset, wallet linking that keeps existing profiles; removed the startup step that cleared sessions. 115 checks pass; sign-in screens and link service verified with a temporary account.
- [ ] Verify with a real wallet: linking an existing saved profile (the ownership move itself) and the confirmation email for a new sign-up; needs a real wallet approval and inbox.

- [x] Add admin-only whitelist wallet CSV under Users with saved registration statuses, secure paginated access, and prepared-file download; seven tests pass including isolated database authorization checks.
- [ ] Verify the admin CSV download in-browser: preview startup is fixed; still needs a signed-in account, now available through email sign-in and unavailable requesting-user admin session.

- [x] Add WL attempt and confirmed-registration events beside existing wallet connection analytics; six catalog schemas validated and success deduplicated.
- [ ] Confirm WL events arrive from a published real-wallet claim: requires publishing and a visitor's successful wallet sign-in; local checks cannot send analytics.

- [x] Require authenticated wallet registration before showing or downloading a WL pass; verify saved wallet/account identity and include the wallet address on the pass.
- [ ] Verify real-wallet WL onboarding: blocked by unavailable wallet approval and preview startup is fixed; still needs a signed-in account, now available through email sign-in.

- [x] Reopen referrals and keep generators available; lock all other visitor pages while retaining admin access. Saved the limited-access setting; six access-policy tests pass.
- [ ] Verify referral onboarding and generator navigation in the browser: preview startup is fixed; still needs a signed-in account, now available through email sign-in; updated page exceptions must be published together with the enabled lock.

- [x] Fix only the eight selected security findings: verified activity, accepted challenges, paid raffle entries, purchased pack access, streamer verification, private activity/supporters, and authenticated owner lookups.
- [x] Validate and update the eight selected finding statuses; 97 project tests pass, live access checks passed as a temporary test user, all other findings unchanged.

- [x] Add privacy-safe wallet connection, signature request, sign-in success, and authentication failure events; schemas and retry regressions validated.
- [ ] Verify live wallet analytics ingestion: blocked by existing blank sandbox startup and unavailable real wallet approval; requires a preview/published connect, cancel, retry, and successful sign-in.
- [x] Restore Connect retry after cancelled or failed Solana sign-in; shared and alternate Connect paths covered by regression checks.
- [x] Repair Reown wallet sign-in adapter, duplicate prompts, and admin session-lock timing; 10 regression tests pass.
- [ ] Verify real admin and new-user sign-in and cancellation/retry: Cloud is healthy; blocked by sandbox startup errors and unavailable real wallet approval.
- [x] Lovable Cloud resumed and its auth/database services are responding normally.

- [x] Admin-only devnet/testnet: devnet/testnet network options now appear only when an admin is logged in (Reown network list gated by verified admin status; WalletProvider adopts test networks only for admins).
- [x] ApeChain generator: stabilized iPad downloads — iOS-safe blob download helper (delayed revoke, `_blank` target) and low-memory ZIP generation (STORE + streamFiles).
- [x] ApeChain generator: added visible ZIP progress, completion guidance, and retry/download-again controls for large iPad downloads.

- [x] Launch payment check: shared Solana lookup with provider headers and a public fallback for deploy and refund; readiness check stops creators before paying; an unconfirmed fee is reused on retry. Live lookups answered on Devnet and Mainnet.
- [ ] Verify a full paid Devnet launch end to end: needs the admin wallet to approve the fee.
- [x] SOL-only: removed the Lily token launch panel and token swaps; reward pool shown and held in SOL.
- [x] SOL reward payouts: top ten traders of the last 30 days share each payout by trading volume (owner's choice); an admin saves a round and approves it from the reward pool wallet (owner confirmed) on the Buyback admin page; paid only after on-chain check. Nine rule tests pass.
- [ ] Verify a real payout round end to end: needs verified trades on the leaderboard and the admin wallet's approval (Devnet first).
- [ ] Fix the reported Unrevealed upload-payment timeout without charging twice, and replace the following null-account mint crash with a safe retryable state; verify transaction confirmation and mint guard tests.

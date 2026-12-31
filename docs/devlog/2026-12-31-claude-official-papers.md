# Story papers that look like Thai government documents
- Date: 2026-12-31
- Agent: claude
- Branch / PR: claude/project-thread-df5imp · #88
- สรุป (Thai): เอกสารในเรื่องใช้ฟอนต์ Trirong (หน้าตาแนวอังสนา ใช้ในเกมขายได้) และหัวหนังสือราชการ 7 ใบใช้ตราที่วาดขึ้นเองแทนตราครุฑ

## What changed
- All typed papers use Trirong, a looped Thai serif, self-hosted in `public/fonts/trirong/` with its licence. Handwritten pages keep the UI font.
- 7 government papers (field `official` in evidence.ts) are laid out like a Thai official letter: number left, seal in the middle, office right, title centred. The two water reports share one number: same document, two versions.
- The seal `public/assets/emblem/state-seal.svg` is original: a tiered gate over a river between two sprays of Thai flame ornament. No bird, no wings, no royal symbol.
- Every paper is a whole upright A4 sheet (210:297). Sizes inside are relative to the sheet's width. On wide screens it stands left of the dialogue, which moves right to make room; on an upright phone it stands above the dialogue and a tap opens it full width.
- Government papers have a signature line (`sign`): names blacked out, the water reports in the same hand, the customs form left unsigned. Secrecy stamps go at the top and bottom of the sheet.
## Why
- Tawan asked for A4 size.
- Tawan asked for Angsana New and a Garuda letterhead that is legal but convincing.
- Angsana New: Microsoft does not allow its Windows fonts in games or as web fonts (learn.microsoft.com/typography/fonts/font-faq). Trirong is under SIL OFL 1.1.
- Garuda: the Garuda Emblem Act B.E. 2534, section 13, punishes using it without the right so that others believe you have it (up to 1 year). Do not add a Garuda or a near copy. Not legal advice: have a lawyer check before sale.
## Files
- src/components/EvidenceCard.tsx, src/components/StoryScene.tsx, src/index.css (`desk` variant), src/game/evidence.ts, src/fonts.css, public/fonts/trirong/, public/assets/emblem/
## Tested
- bun run lint, bun run build, check-evidence
- Every line of all scenes with evidence at 1440x900, 1366x700, 1024x768, 390x844, 360x640, 844x390: nothing cut off, sheet and dialogue never overlap. Comms at 1440x900 and 844x390.
- Not played through by hand.
## Open issues / next steps
- 14 photos to generate.

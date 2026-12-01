# Durability check

Test: if Claude became 100x smarter and free tomorrow, which parts of this business would still be valuable? Software, content, analysis and generic automation get cheap. Score each moat below as `strong`, `weak` or `none` for the product, with evidence. Skip rows that clearly don't apply.

| Moat | Examples (what survives) |
|---|---|
| Network | Network effects, supply-side and demand-side networks, marketplace liquidity and density, geographic density, community |
| Data | Proprietary real-world data, data flywheel, user-generated network data, transaction history and reputation graph |
| Trust | Brand, reputation, human relationships, institutional relationships, exclusive partnerships |
| Legal and regulatory | Licences, compliance infrastructure, certification and credentials, identity and verification, IP and legal ownership |
| Money | Payments and financial rails, embedded financing, insurance and underwriting, owning the transaction |
| Physical | Physical infrastructure and execution, scarce assets or resources, capital-intensive infrastructure, economies of scale |
| Lock-in | Switching costs, workflow and operational lock-in, deep integrations and ecosystem, proprietary protocols and standards |
| Liability | Outcome guarantees, taking on risk, tacit operational know-how, distribution |

Rules:
- A moat counts only if a free, smarter AI does not erase it. "Better UX" or "AI features" is `none`.
- Label evidence *Observed* (competitor holds it, with source) or *Inferred* (our reading).
- Output: a table in `docs/research/market.md` (see [template.md](template.md)) and one line naming the weakest link in the plan.

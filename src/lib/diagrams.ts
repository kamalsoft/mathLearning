// Mermaid sources from CLAUDE.md §2.1–2.4. Correction: x4 own term is (10 − d) + 5·odd(d).
export const DIAGRAMS = {
  stageFlow: `flowchart LR
    S1["Stage 1: Foundation<br/>Right-to-left neighbor rules<br/>Gate: >=90% on 5-digit"] --> S2["Stage 2: Verification & Addition<br/>Eleven Rule ticks + mod-9 check<br/>Gate: Check every drill"]
    S2 --> S3["Stage 3: Multi-Digit UT<br/>One-line outside/inside pairs<br/>Ramp: 2x2 -> 3x2 -> 4x3"]
    S3 --> S4["Stage 4: Division & Squares<br/>Working figure, NT, (a+b)^2<br/>Left-to-right readout"]
    S4 --> S5["Stage 5: Expert Hybrid<br/>Zero-pen mental execution<br/>Factoring & complements"]`,
  decisionMap: `flowchart TD
    START["Prepend 0 to multiplicand<br/>Current digit d, right neighbor n"] --> T1{"Tier 1: Additive<br/>x2, x11, x12"}
    START --> T2{"Tier 2: Half Neighbor<br/>x5, x6, x7 (floor n/2)"}
    START --> T3{"Tier 3: Subtraction<br/>x9, x8, x4, x3"}
    T1 --> T1_OUT["x2: 2d | x11: d+n | x12: 2d+n"]
    T2 --> T2_ODD{"Is d odd?"}
    T2_ODD -- Yes --> T2_PLUS5["Base + 5 (d is odd, drop .5 on n)"]
    T2_ODD -- No --> T2_EVEN["Base only (drop .5 on n)"]
    T3 --> T3_POS{"Column position"}
    T3_POS -- Rightmost --> T3_R["x9: 10-d | x8: 2(10-d)"]
    T3_POS -- Middle --> T3_M["x9: (9-d)+n | x8: 2(9-d)+n<br/>x4/x3 add floor(n/2) + odd5"]
    T3_POS -- Leading_0 --> T3_L["x9: n-1 | x8: n-2<br/>x4: floor(n/2)-1 | x3: floor(n/2)-2"]`,
  tier12: `flowchart LR
    subgraph Tier1["Tier 1 Additive"]
        U2["x2: 2d + carry"] --> U11["x11: d + n + carry"] --> U12["x12: 2d + n + carry"]
    end
    subgraph Tier2["Tier 2 Half Neighbor (floor n/2)"]
        H5["x5: floor(n/2) + odd5 + carry"] --> H6["x6: d + floor(n/2) + odd5 + carry"] --> H7["x7: 2d + floor(n/2) + odd5 + carry"]
    end`,
  tier3: `flowchart LR
    subgraph X9["x9"]
        X9R["10-d"] --> X9M["(9-d)+n+c"] --> X9L["n-1+c"]
    end
    subgraph X8["x8"]
        X8R["2(10-d)"] --> X8M["2(9-d)+n+c"] --> X8L["n-2+c"]
    end
    subgraph X4["x4"]
        X4R["(10-d)+5*"] --> X4M["(9-d)+floor(n/2)+5*+c"] --> X4L["floor(n/2)-1+c"]
    end
    subgraph X3["x3"]
        X3R["2(10-d)+5*"] --> X3M["2(9-d)+floor(n/2)+5*+c"] --> X3L["floor(n/2)-2+c"]
    end`,
  eleven: `flowchart TD
    COL["Column sum: running += d"] --> CHK{"running >= 11?"}
    CHK -- Yes --> TICK["ticks += 1; running -= 11"]
    CHK -- No --> NEXT["Next digit"]
    TICK --> NEXT
    NEXT --> TOTAL["Column total = ticks × 11 + remainder"]`,
  mod9: `flowchart TD
    A["Factor A: digit sum → mod 9"] --> M["Multiply the two residues, mod 9"]
    B["Factor B: digit sum → mod 9"] --> M
    M --> CMP{"Equals mod 9 of the claimed product?"}
    CMP -- Yes --> PASS["Passes: keep going (cannot see transpositions)"]
    CMP -- No --> FAIL["Fails: recheck the column that broke"]`,
  ut: `flowchart LR
    SWEEP["Start at the units column"] --> PAIRS["List digit pairs whose positions sum to k<br/>outside pairs first, then inside"]
    PAIRS --> SUM["Sum the pair products + carry-in"]
    SUM --> WRITE["Write the units digit"]
    WRITE --> CARRY["Tens digit carries left"]
    CARRY --> NEXT["Next column"]`,
  factor: `flowchart LR
    N["n"] --> D1["÷4 (or ÷8)"]
    D1 --> Q["quotient q, remainder r"]
    Q --> X1["q × 100 (or × 1000)"]
    Q --> R["r × 25 (or × 125)"]
    X1 --> ADD["Add the two parts"]
    R --> ADD`,
  complement: `flowchart LR
    X["x, k digits"] --> LAST["Last non-zero digit d → 10 − d"]
    LAST --> LEFT["Digits left of it → 9 − d"]
    LEFT --> RIGHT["Zeros to its right → 0"]`,
  remediation: `flowchart LR
    ERR["errorTag emitted"] --> MAP{"Remediation Router"}
    MAP -- "missed_odd_plus_5 / halving_remainder_error" --> T2D["Show Tier 2 odd-parity & floor(n/2) card"]
    MAP -- "wrong_rule_formula / neighbor_misalignment" --> T3D["Show Tier 3 complement/leading-0 diagram"]
    MAP -- "ut_pair_window_error" --> UTD["Replay the 2×2 UT window"]
    MAP -- "digit_sum_mismatch" --> M9D["Run the mod-9 drill"]`,
} as const;

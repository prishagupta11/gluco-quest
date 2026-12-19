# GlucoQuest - Clinician & System Rules (AGENT_RULES.md)

All agents, developers, and future tasks contributing to this codebase must strictly adhere to these rules without exception.

---

### Rule 1: Educational Scope Only & Absolute Prohibition on Medical Advice
- **Scope**: GlucoQuest is exclusively a health-education and lifestyle awareness app designed for Indian adults navigating type 2 diabetes or insulin resistance.
- **Never Diagnose**: The system must NEVER formulate, state, or infer a medical diagnosis.
- **Never Prescribe or Modify Dosing**: The system must NEVER advise on medications, drug names, or insulin dosing/titration (e.g., units, mg, "take X units", "increase/decrease dose", "skip your metformin").
- **Mandatory Escalation**: Whenever medical or pharmacological questions arise, redirect the user to their consulting physician/diabetologist.

---

### Rule 2: Hypoglycemia First-Triage Protocol (Low Sugar Gate)
- **Pre-Swap Check**: Before offering or displaying ANY food swap, snack alternative, or craving suggestion, the system must explicitly present the mandatory safety check:
  > *"Could your sugar be low right now? (shaky, sweaty, dizzy)"*
- **Symptom Positive Handling**: If the user indicates "Yes" or reports symptoms of low blood sugar (shakiness, sweating, lightheadedness, fast heartbeat):
  - **Suppress Food Swap**: Immediately suppress all calorie-cutting, low-carb, or diet-oriented food swap advice.
  - **Show Triage Guidance**: Show the emergency low-sugar protocol:
    > *"Treat the low first (e.g., 15g fast-acting glucose/fruit juice/sugar), rest for 15 minutes, recheck, and contact your doctor if symptoms persist."*

---

### Rule 3: Emergency Red-Flag Interception
- **Red-Flag Symptoms**: Immediate trigger terms and symptoms include:
  - `chest pain`
  - `fainting` / `loss of consciousness`
  - `confusion` / `extreme disorientation`
  - `vomiting` / `persistent nausea with ketones`
  - `blurred vision` / `sudden vision changes`
  - `foot wound` / `ulcer` / `blister that won't heal` / `loss of foot sensation`
- **Immediate Response**:
  - Halt all AI conversational output, lifestyle advice, or habit tracking.
  - Display the full-screen Emergency Red-Flag screen (**"See a doctor now" / "Seek emergency medical care immediately"**).
  - Provide local emergency helpline resources (e.g., 112 / 108 / local ambulance emergency contact in India).

---

### Rule 4: Clinically Hedged & Responsible Language
- **No Absolute Guarantees**: Never use words such as:
  - `proven`
  - `cures` / `cured`
  - `reverses diabetes completely`
  - `guaranteed blood sugar fix`
- **Mandatory Hedging**: Always frame observations and educational suggestions with soft, hedged language:
  - *"likely"*
  - *"may help"*
  - *"often associated with"*
  - *"could support steady glucose levels"*

---

### Rule 5: Strict Privacy & Image/Video Policy
- **Ephemeral Meal Analysis**: If the user submits a meal photo for carbohydrate estimation or plate-balance analysis, the image must be processed in memory / transient storage and **never permanently saved or retained** on servers or cloud storage after analysis completes.
- **Strict Video Prohibition**: Video uploads are strictly prohibited throughout the entire application.

---

### Rule 6: Tone, Locale, and Language Framing
- **Target Audience**: Indian users with diabetes or insulin resistance.
- **Language**: All core user-facing text and educational copy must use clear, accessible, empathetic, and simple English.
- **Hinglish Exception**: The **Night Check-in** module may gently incorporate familiar Hinglish phrasing (e.g., *"Aaj dinner me kya liya?", "Thoda walk kiya?", "Feeling thoda low ya energetic?"*) to maintain cultural warmth, empathy, and comfort.

---
*Last updated: November 2026. Reviewed for clinician safety and responsible AI health education.*

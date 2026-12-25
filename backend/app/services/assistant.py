"""MoodSphere Assistant.

Rule-based by default (no API key needed). If ANTHROPIC_API_KEY is set, replies
come from Claude instead, with the same safety rules. The assistant NEVER
detects emotions itself — it only receives the classifier's estimate, if any.
"""
from __future__ import annotations

import logging
import random
import re

import httpx

from app.config import get_settings
from app.services.recommendations import get_recommendations

log = logging.getLogger("moodsphere.assistant")
settings = get_settings()

CRISIS_PATTERNS = re.compile(
    r"\b(suicid\w*|kill (myself|me)|end (my|it all)|want to die|don'?t want to (live|be alive)|"
    r"self[- ]?harm|hurt(ing)? myself|cut(ting)? myself|no reason to live)\b",
    re.I,
)

CRISIS_REPLY = (
    "I'm really sorry you're feeling this way, and I'm glad you said something. You deserve support from a real "
    "person right now.\n\n"
    "• If you are in immediate danger, please call your local emergency number.\n"
    "• You can find a free, confidential crisis line in your country at https://findahelpline.com\n"
    "• If you can, reach out to someone you trust — a friend, family member, teacher or doctor — and let them know "
    "how you're feeling.\n\n"
    "I'm an automated assistant and can't provide crisis support, but you don't have to go through this alone."
)

EXPLAIN = {
    "happy": "The model saw features it associates with a happy expression — typically raised cheeks and upturned lip corners (a smile).",
    "sad": "The model saw features it associates with a sad expression — often lowered lip corners, inner brows raised, or a downward gaze.",
    "angry": "The model saw features it associates with an angry expression — usually lowered, drawn-together brows and tightened lips or eyes.",
    "fear": "The model saw features it associates with a fearful expression — often raised brows, widened eyes and stretched lips.",
    "surprise": "The model saw features it associates with surprise — raised brows, wide-open eyes and an open mouth.",
    "disgust": "The model saw features it associates with disgust — a wrinkled nose and raised upper lip.",
    "neutral": "The model didn't see strong expression features, so it estimated a neutral, relaxed expression.",
}

CAVEAT = (
    "Keep in mind this is an estimate of your *facial expression* from a model trained on FER-2013 images — "
    "it can't know how you actually feel. Lighting, head angle, glasses and simply resting your face differently "
    "all affect the result."
)

DEFAULT_SUGGESTIONS = [
    "Explain my detected expression",
    "Suggest an activity",
    "Give me a breathing exercise",
    "Motivate me",
]


def _rec(emotion: str | None) -> dict:
    return get_recommendations(emotion or "neutral") or get_recommendations("neutral")  # type: ignore[return-value]


def _bullets(items: list[dict], n: int = 3) -> str:
    return "\n".join(f"• **{it['title']}** — {it['description']}" for it in items[:n])


def rule_based_reply(message: str, emotion: str | None) -> tuple[str, list[str]]:
    m = message.lower().strip()
    rec = _rec(emotion)
    mood = emotion or "neutral"
    mood_note = (
        f"Your most recent estimated expression was **{emotion}**." if emotion
        else "I don't have a recent scan result, so here are general ideas. Run a scan in the Emotion Scanner for tailored ones."
    )

    def has(*words: str) -> bool:
        return any(re.search(rf"\b{w}", m) for w in words)

    if re.match(r"^(hi|hello|hey|hiya|salam|assalam\w*|good (morning|afternoon|evening))\b", m) and len(m.split()) <= 5:
        greet = f" I see your last estimated expression was **{emotion}**." if emotion else ""
        return (f"Hello! I'm the MoodSphere Assistant.{greet} I can explain your scan results, suggest activities, "
                "share breathing exercises or give you a motivational boost. What would you like?", DEFAULT_SUGGESTIONS)

    if has("explain", "what does", "why", "mean", "detected", "my expression", "my mood", "result"):
        if not emotion:
            return ("I don't have a scan result yet. Open the **Emotion Scanner**, start your camera and I'll be able to "
                    "explain what the model estimated.\n\n" + CAVEAT, ["How does the detection work?", "Suggest an activity"])
        return (f"{EXPLAIN[emotion]}\n\n{CAVEAT}", ["Suggest an activity", "How accurate is it?", "Motivate me"])

    if has("accura", "how does", "how do you", "how it works", "model", "algorithm", "trained", "detection"):
        return ("Here's how MoodSphere works:\n\n"
                "1. **MediaPipe** finds your face in the webcam frame (in your browser for the live overlay, and on the server for the crop).\n"
                "2. The face is cropped, converted to grayscale and resized to 48×48 pixels.\n"
                "3. A convolutional neural network trained on the **FER-2013** dataset (7 expression classes) outputs a probability for each expression.\n"
                "4. The highest probability is shown as the estimated expression, with its confidence.\n\n"
                "Expression models on FER-2013 are far from perfect — check the Dashboard's model card for this model's measured test accuracy. "
                + CAVEAT, ["Is my data stored?", "Explain my detected expression"])

    if has("privacy", "data", "stored", "store", "save", "image", "camera", "recording"):
        return ("Your privacy matters:\n\n• Webcam frames are analysed in memory and **never saved** — no images or video are stored.\n"
                "• Only the result (expression, confidence, time) is saved, and only if you turned on history in **Profile → Privacy**.\n"
                "• You can delete individual records, clear your history, or delete your account at any time.",
                ["How does the detection work?", "Suggest an activity"])

    if has("music", "song", "playlist", "listen"):
        items = rec["categories"]["music"]
        return (f"{mood_note}\n\nMusic ideas for a **{mood}** mood:\n\n{_bullets(items)}\n\nYou'll find one-click YouTube and Spotify "
                "searches on the **Recommendations** page.", ["Suggest an activity", "Motivate me"])

    if has("breath", "calm", "stress", "anxious", "anxiety", "panic", "nervous", "relax", "tense"):
        return ("Let's try **box breathing** together:\n\n1. Breathe in through your nose for **4** seconds\n2. Hold for **4** seconds\n"
                "3. Breathe out slowly for **4** seconds\n4. Hold for **4** seconds\n\nRepeat 4 times. If you prefer, try "
                "breathing in for 4 and out for 6–8 seconds — longer exhales help your body relax.",
                ["Give me a grounding exercise", "Suggest calming music", "Motivate me"])

    if has("ground", "5-4-3", "overwhelm"):
        return ("Try the **5-4-3-2-1 grounding** technique:\n\n• 5 things you can **see**\n• 4 things you can **touch**\n"
                "• 3 things you can **hear**\n• 2 things you can **smell**\n• 1 thing you can **taste**\n\n"
                "Take your time with each one. It brings your attention back to the present moment.",
                ["Give me a breathing exercise", "Suggest an activity"])

    if has("motivat", "inspire", "quote", "encourag", "boost"):
        line = random.choice(rec["categories"]["motivation"])
        return (f"✨ *{line}*\n\nYou're doing better than you think. What's one small thing you could do in the next 10 minutes "
                "that your future self would thank you for?", ["Suggest an activity", "Help me focus"])

    if has("focus", "study", "productiv", "work", "concentrat", "procrastinat"):
        return ("Try the **Pomodoro technique**:\n\n1. Pick one task\n2. Work for **25 minutes** with notifications off\n"
                "3. Take a **5-minute** break (stand up, stretch, water)\n4. After 4 rounds, take a longer 15–30 minute break\n\n"
                f"For your current mood:\n{_bullets(rec['categories']['productivity'], 2)}",
                ["Motivate me", "Give me a breathing exercise"])

    if has("sleep", "tired", "insomnia", "exhausted", "rest"):
        return ("Some general sleep-friendly habits:\n\n• Keep a consistent bedtime and wake-up time\n• Dim screens 30–60 minutes before bed\n"
                "• Avoid caffeine late in the day\n• Keep your room cool, dark and quiet\n• If your mind is busy, write tomorrow's to-do list before bed\n\n"
                "If sleep problems continue for weeks, it's worth talking to a doctor.",
                ["Give me a breathing exercise", "Suggest an activity"])

    if has("suggest", "recommend", "activity", "what should", "what can i do", "bored", "idea", "help"):
        acts = rec["categories"]["activities"]
        well = rec["categories"]["wellness"]
        return (f"{mood_note}\n\n**Activities**\n{_bullets(acts)}\n\n**Wellness tip**\n{_bullets(well, 1)}",
                ["Suggest calming music", "Motivate me", "Help me focus"])

    if has("thank", "thanks", "great", "awesome", "nice"):
        return ("You're welcome! I'm here whenever you need a suggestion or a quick reset. 💜", DEFAULT_SUGGESTIONS)

    if has("bye", "goodbye", "see you"):
        return ("Take care! Remember to be kind to yourself today. 👋", [])

    if has("sad", "lonely", "down", "upset", "depress", "cry"):
        well = _rec("sad")["categories"]
        return ("I'm sorry you're feeling low. A few gentle things that sometimes help:\n\n"
                f"{_bullets(well['wellness'], 2)}\n{_bullets(well['activities'], 2)}\n\n"
                "If this feeling stays for a long time or gets heavy, talking to someone you trust or a professional can really help.",
                ["Give me a breathing exercise", "Motivate me", "Suggest calming music"])

    return ("I'm not sure I understood that, but I can help with:\n\n• **Explaining** your detected expression\n• **Activities** and **music** for your mood\n"
            "• **Breathing** and **grounding** exercises\n• **Focus** and **sleep** tips\n• A dose of **motivation**\n\nWhat would you like?",
            DEFAULT_SUGGESTIONS)


SYSTEM_PROMPT = """You are MoodSphere Assistant, a friendly, concise wellbeing helper inside the MoodSphere AI web app.
Facts about the app: a CNN trained on FER-2013 estimates the user's FACIAL EXPRESSION (angry, disgust, fear, happy,
neutral, sad, surprise) from a webcam frame. You did NOT detect anything yourself; you only receive that estimate.
Rules:
- Always describe results as an estimated facial expression, never as a definitive emotional or psychological state.
- Offer practical self-care, activity, music, productivity and motivational suggestions.
- You are not a doctor or therapist: no diagnosis, no medical or psychological treatment advice.
- If the user mentions self-harm or suicide, respond with care and point them to local emergency services and https://findahelpline.com.
- Keep replies under 180 words. Use short paragraphs or bullet points. Markdown **bold** is allowed."""


async def llm_reply(message: str, history: list[dict], emotion: str | None) -> str | None:
    if not settings.anthropic_api_key:
        return None
    context = f"Latest estimated facial expression from the classifier: {emotion or 'none (no scan yet)'}."
    msgs = [{"role": t["role"], "content": t["content"]} for t in history[-10:] if t["content"].strip()]
    # The API requires alternating roles starting with "user"
    while msgs and msgs[0]["role"] != "user":
        msgs.pop(0)
    msgs.append({"role": "user", "content": message})
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            r = await client.post(
                "https://api.anthropic.com/v1/messages",
                headers={
                    "x-api-key": settings.anthropic_api_key,
                    "anthropic-version": "2023-06-01",
                    "content-type": "application/json",
                },
                json={
                    "model": settings.anthropic_model,
                    "max_tokens": 500,
                    "system": f"{SYSTEM_PROMPT}\n{context}",
                    "messages": msgs,
                },
            )
            r.raise_for_status()
            data = r.json()
            return "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text").strip() or None
    except Exception as exc:  # noqa: BLE001
        log.warning("LLM call failed, using rule-based assistant: %s", exc)
        return None


async def chat(message: str, history: list[dict], emotion: str | None) -> dict:
    if CRISIS_PATTERNS.search(message):
        return {"reply": CRISIS_REPLY, "source": "rule-based", "suggestions": ["Give me a grounding exercise"]}
    reply = await llm_reply(message, history, emotion)
    if reply:
        return {"reply": reply, "source": "llm", "suggestions": DEFAULT_SUGGESTIONS[:3]}
    text, sugg = rule_based_reply(message, emotion)
    return {"reply": text, "source": "rule-based", "suggestions": sugg}

from datetime import datetime
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import HTTPException
import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.models import EmergencyAlert, Household, HouseholdMember
from app.schemas.care import AssistantChatResponse, SimpleChatResponse
from app.services import care_service
from app.services.time_service import get_india_now

LanguageCode = Literal["en", "hi", "mr"]

URGENT_KEYWORDS = (
    "chest pain",
    "chest discomfort",
    "tightness in chest",
    "can't breathe",
    "cannot breathe",
    "difficulty breathing",
    "shortness of breath",
    "unconscious",
    "faint",
    "fainted",
    "collapse",
    "stroke",
    "slurred speech",
    "one side weak",
    "severe fall",
    "bleeding",
    "emergency",
    "ambulance",
    "सीने में दर्द",
    "सांस",
    "बेहोश",
    "गिर ग",
    "खून",
    "आपात",
    "छातीत दुख",
    "श्वास",
    "बेशुद्ध",
    "रक्तस्त्राव",
)

CAUTION_KEYWORDS = (
    "dizzy",
    "dizziness",
    "fever",
    "vomit",
    "nausea",
    "missed dose",
    "missed medicine",
    "forgot medicine",
    "sugar low",
    "low bp",
    "high bp",
    "blood pressure",
    "headache",
    "pain",
    "tired",
    "weak",
    "anxious",
    "चक्कर",
    "बुखार",
    "दवा",
    "दर्द",
    "बीपी",
    "शुगर",
    "कमजोर",
    "डोकेदुखी",
    "ताप",
    "औषध",
    "थकवा",
)

DISCLAIMERS: dict[LanguageCode, str] = {
    "en": "General wellness & care coordination guidance — not a medical diagnosis. In an emergency, use One-Tap SOS or call medical services (108/112).",
    "hi": "यह केवल सामान्य स्वास्थ्य और देखभाल मार्गदर्शन है — चिकित्सकीय निदान नहीं। आपात स्थिति में तुरंत One-Tap SOS उपयोग करें या 108/112 पर कॉल करें।",
    "mr": "ही केवळ सामान्य आरोग्य व काळजी माहिती आहे — वैद्यकीय निदान नाही. आणीबाणीत तात्काळ One-Tap SOS वापरा किंवा 108/112 वर कॉल करा.",
}

DEFAULT_PROMPTS: dict[LanguageCode, list[str]] = {
    "en": [
        "What tasks or medicines are open today?",
        "How is the recent wellness diary?",
        "Share hydration and fall-safety tips",
    ],
    "hi": [
        "आज कौन सी दवाइयाँ या कार्य बाकी हैं?",
        "हाल की स्वास्थ्य डायरी कैसी है?",
        "पानी पीने और सुरक्षित चलने के सुझाव दें",
    ],
    "mr": [
        "आज कोणती औषधे किंवा कामे बाकी आहेत?",
        "अलीकडील आरोग्य डायरी कशी आहे?",
        "पाणी पिणे आणि सुरक्षित चालण्याचे सल्ले द्या",
    ],
}

def _detect_triage(text: str) -> tuple[Literal["routine", "caution", "urgent"], bool]:
    lowered = text.lower()
    if any(keyword in lowered for keyword in URGENT_KEYWORDS):
        return "urgent", True
    if any(keyword in lowered for keyword in CAUTION_KEYWORDS):
        return "caution", False
    return "routine", False

def _format_due_datetime(iso_ts: str, time_zone: str) -> str:
    dt = datetime.fromisoformat(iso_ts)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=ZoneInfo(time_zone))
    return dt.astimezone(ZoneInfo(time_zone)).strftime("%d %b %I:%M %p").lstrip("0")

def _try_nvidia_reply(
    *,
    message: str,
    language: LanguageCode,
    viewer_name: str,
    viewer_role: str,
    elder_name: str,
    household_name: str,
    address_label: str,
    mumbai_time_str: str,
    tasks_summary: str,
    wellness_summary: str,
    emergencies_summary: str,
    triage_level: Literal["routine", "caution", "urgent"],
    history: list[dict[str, str]],
) -> tuple[str, str] | None:
    settings = get_settings()
    if not settings.nvidia_configured:
        return None

    lang_name = {"en": "English", "hi": "Hindi (हिन्दी)", "mr": "Marathi (मराठी)"}[language]
    system_prompt = (
        "You are Elder Care AI Health Assistant for a home elder care coordination platform in India (IST). "
        f"Always respond naturally, empathetically, and clearly in {lang_name} (3 to 6 helpful sentences, or concise steps). "
        "Base your answer strictly on the real-time household data below when answering questions about schedules, medicines, "
        "caregivers, wellness logs, or emergencies. Never invent fake medicines or claim medical diagnosis. "
        "If triage_level is urgent or red-flag symptoms appear (chest pain, breathing difficulty, collapse, severe fall), "
        "immediately instruct the user to press the red SOS alert button or call 108 / 112 in India."
    )
    context_block = (
        f"Current Mumbai Time (IST): {mumbai_time_str}\n"
        f"Household: {household_name} ({address_label})\n"
        f"Older Adult: {elder_name}\n"
        f"Speaking With: {viewer_name} ({viewer_role})\n"
        f"Triage Screen: {triage_level}\n"
        f"Household Schedule & Upcoming Tasks:\n{tasks_summary}\n"
        f"Recent Wellness Diary Notes:\n{wellness_summary}\n"
        f"Emergency Status:\n{emergencies_summary}"
    )

    chat_messages: list[dict[str, str]] = [
        {"role": "system", "content": f"{system_prompt}\n\n--- LIVE HOUSEHOLD CONTEXT ---\n{context_block}"}
    ]
    for item in history[-6:]:
        role = item.get("role")
        content = (item.get("content") or "").strip()
        if role in ("user", "assistant") and content:
            chat_messages.append({"role": role, "content": content[:500]})
    chat_messages.append({"role": "user", "content": message})

    url = f"{settings.nvidia_base_url.rstrip('/')}/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.nvidia_api_key.strip()}",
        "Content-Type": "application/json",
    }
    models_to_try = list(dict.fromkeys([settings.nvidia_model.strip(), "qwen/qwen4-35b-a3b"]))
    short_fallback: tuple[str, str] | None = None
    last_exc: Exception | None = None

    for idx, model_id in enumerate(models_to_try):
        if not model_id:
            continue
        payload = {
            "model": model_id,
            "messages": chat_messages,
            "temperature": 0.35,
            "max_tokens": 420,
        }
        per_model_timeout = 15.0 if idx == 0 and len(models_to_try) > 1 else 22.0
        try:
            with httpx.Client(timeout=per_model_timeout) as client:
                resp = client.post(url, headers=headers, json=payload)
                if resp.status_code != 200:
                    continue
                data = resp.json()
                choices = data.get("choices") or []
                if choices:
                    content = (choices[0].get("message", {}).get("content") or "").strip()
                    if len(content) >= 24:
                        return content, model_id
                    if content and short_fallback is None:
                        short_fallback = (content, model_id)
        except httpx.TimeoutException as exc:
            last_exc = exc
            continue
        except Exception:
            continue
    if short_fallback is not None:
        return short_fallback
    if isinstance(last_exc, httpx.TimeoutException):
        raise HTTPException(
            status_code=504,
            detail="Elder Care AI timed out waiting for NVIDIA NIM. Please retry in a moment.",
        ) from last_exc
    return None

def _try_gemini_reply(
    *,
    message: str,
    language: LanguageCode,
    viewer_name: str,
    elder_name: str,
    household_name: str,
    tasks_summary: str,
    wellness_summary: str,
    triage_level: Literal["routine", "caution", "urgent"],
) -> str | None:
    settings = get_settings()
    api_key = settings.gemini_api_key.strip()
    if not api_key or api_key.startswith(("your-", "PASTE_", "REPLACE_")):
        return None

    lang_name = {"en": "English", "hi": "Hindi (हिन्दी)", "mr": "Marathi (मराठी)"}[language]
    system_prompt = (
        "You are Elder Care AI Health Assistant for home elder care coordination in India. "
        f"Reply concisely (max 4 short sentences) in {lang_name} using warm, calm, easy-to-read phrasing suitable for older adults and family caregivers. "
        "Do NOT prescribe medications or diagnose disease. If symptoms sound urgent (chest pain, breathing trouble, fainting, severe fall), advise triggering Elder Care AI SOS or calling 108/112 immediately. "
        "Use the household facts provided below accurately."
    )
    user_context = (
        f"Household: {household_name}\n"
        f"Older adult: {elder_name}\n"
        f"Viewer: {viewer_name}\n"
        f"Triage screen: {triage_level}\n"
        f"Today tasks: {tasks_summary}\n"
        f"Recent wellness diary: {wellness_summary}\n"
        f"Question: {message}"
    )
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.gemini_model}:generateContent?key={api_key}"
    )
    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_context}]}],
        "generationConfig": {"temperature": 0.35, "maxOutputTokens": 260},
    }
    try:
        resp = httpx.post(url, json=payload, timeout=8.0)
        resp.raise_for_status()
        data = resp.json()
        candidates = data.get("candidates") or []
        if candidates:
            parts = candidates[0].get("content", {}).get("parts") or []
            text = "".join(str(p.get("text", "")) for p in parts).strip()
            if text:
                return text
    except Exception:
        return None
    return None

def _build_local_reply(
    *,
    message: str,
    language: LanguageCode,
    elder_name: str,
    household_name: str,
    triage_level: Literal["routine", "caution", "urgent"],
    open_tasks_lines: list[str],
    wellness_lines: list[str],
) -> str:
    lowered = message.lower()

    if triage_level == "urgent":
        if language == "hi":
            return (
                "ये लक्षण गंभीर हो सकते हैं (जैसे सीने में दर्द, सांस लेने में कठिनाई या चक्कर/बेहोशी)। "
                "कृपया नीचे दिए गए One-Tap SOS बटन से तुरंत परिवार और आपात सेवा (108/112) को सचेत करें, "
                "बुजुर्ग को आराम से बैठाएं या लिटाएं और किसी को पास रहने दें।"
            )
        if language == "mr":
            return (
                "ही लक्षणे तातडीची असू शकतात (उदा. छातीत दुखणे, श्वास घेण्यास त्रास किंवा चक्कर). "
                "कृपया खालील One-Tap SOS बटणाने तात्काळ कुटुंबाला व आपत्कालीन सेवेला (108/112) कळवा, "
                "आणि डॉक्टर येईपर्यंत व्यक्तीला शांत बसवून सोबत रहा."
            )
        return (
            "These symptoms can require urgent medical attention. "
            "Please trigger One-Tap SOS right below or call emergency services (108 / 112) immediately, "
            "help the older adult rest comfortably seated or lying safely, and keep a family member close by."
        )

    asks_schedule = any(
        k in lowered
        for k in ("task", "schedule", "due", "medicine", "meds", "pill", "who", "help", "दवा", "कार्य", "कौन", "औषध", "कामे", "कोण")
    )
    asks_wellness = any(
        k in lowered
        for k in ("wellness", "diary", "mood", "feel", "sleep", "bp", "sugar", "स्वास्थ्य", "डायरी", "आरोग्य", "झोप")
    )
    asks_hydration = any(
        k in lowered
        for k in ("water", "hydrat", "fall", "walk", "tip", "diet", "पानी", "चलने", "सुझाव", "पाणी", "सल्ले")
    )

    if asks_schedule:
        tasks_text = "; ".join(open_tasks_lines) if open_tasks_lines else "All scheduled items for today are complete."
        if language == "hi":
            return (
                f"आज के बाकी कार्य और जिम्मेदार देखभालकर्ता: {tasks_text}। "
                "दवाई का कोई भी समय बदलने या छूटने पर कृपया परिवार के मुख्य देखभालकर्ता व डॉक्टर से सलाह लें।"
            )
        if language == "mr":
            return (
                f"आजची प्रलंबित कामे व जबाबदार सदस्य: {tasks_text}. "
                "औषधाची वेळ चुकल्यास किंवा बदल करायचा असल्यास डॉक्टरांचा सल्ला नक्की घ्या."
            )
        return (
            f"Today's active schedule items: {tasks_text}. "
            "Always keep water nearby for doses, and check with a clinician before changing or doubling any missed medication dose."
        )

    if asks_wellness or triage_level == "caution":
        wellness_text = wellness_lines[0] if wellness_lines else "No recent wellness diary entry recorded yet."
        if language == "hi":
            return (
                f"नवीनतम स्वास्थ्य डायरी प्रविष्टि: {wellness_text}। "
                "यदि हल्का चक्कर, थकान या बीपी/शुगर में बदलाव लगे तो पानी पिएं, आराम करें और रीडिंग स्वास्थ्य डायरी में दर्ज करें; लक्षण बढ़ने पर डॉक्टर से संपर्क करें।"
            )
        if language == "mr":
            return (
                f"ताज्या आरोग्य डायरीची नोंद: {wellness_text}. "
                "थकवा, चक्कर किंवा बीपी/शुगरमध्ये बदल जाणवल्यास शांत बसा, पाणी प्या आणि नोंद डायरीत लिहा; त्रास वाढल्यास डॉक्टरांशी संपर्क साधा."
            )
        return (
            f"Latest wellness diary update: {wellness_text}. "
            "If someone feels dizzy, tired, or feverish, help them sit calmly, sip water, record temperature or BP/sugar in the Wellness Diary, and consult their doctor if symptoms persist."
        )

    if asks_hydration:
        if language == "hi":
            return (
                "वरिष्ठ जनों के लिए 3 सरल दैनिक आदतें: हर 2 घंटे में 1 गिलास पानी पिएं, "
                "रास्ते की रोशनी व चप्पल की ग्रिप जांचें ताकि फिसलन न हो, और भोजन के बाद 10 मिनट हल्की टहलना करें।"
            )
        if language == "mr":
            return (
                "ज्येष्ठांसाठी 3 सोप्या सवयी: दर 2 तासांनी थोडे पाणी प्या, "
                "घरात पुरेसा उजेड व न घसरणारी चप्पल वापरा, आणि जेवणानंतर 10 मिनिटे सावकाश चाला."
            )
        return (
            "Three steady elder wellness habits: offer small glasses of water across the morning and afternoon, "
            "keep walkways brightly lit with non-slip footwear to prevent falls, and track sleep or appetite notes in the Wellness Diary."
        )

    open_summary = "; ".join(open_tasks_lines[:2]) if open_tasks_lines else "no open items yet"
    if language == "hi":
        return (
            f"{elder_name} ({household_name}) की आज की देखभाल स्थिति: {open_summary}। "
            "आप मुझसे आज की दवाइयाँ, स्वास्थ्य डायरी, ब्लड प्रेशर/शुगर देखभाल टिप्स या किसी लक्षण के बारे में पूछ सकते हैं।"
        )
    if language == "mr":
        return (
            f"{elder_name} ({household_name}) यांची आजची काळजी स्थिती: {open_summary}. "
            "तुम्ही मला आजची औषधे, आरोग्य डायरी, बीपी/शुगर काळजी किंवा लक्षणांबद्दल विचारू शकता."
        )
    return (
        f"Elder Care AI is tracking {household_name} for {elder_name} ({open_summary}). "
        "Ask about today's medicines, who is helping next, wellness diary notes, hydration tips, or symptom guidance."
    )

def _prompts_for_elder(language: LanguageCode, elder_name: str) -> list[str]:
    if language == "hi":
        return [
            f"{elder_name} की कौन सी दवाइयाँ या कार्य बाकी हैं?",
            f"{elder_name} की हाल की स्वास्थ्य डायरी कैसी है?",
            "पानी पीने और सुरक्षित चलने के सुझाव दें",
        ]
    if language == "mr":
        return [
            f"{elder_name} यांची कोणती औषधे किंवा कामे बाकी आहेत?",
            f"{elder_name} यांची अलीकडील आरोग्य डायरी कशी आहे?",
            "पाणी पिणे आणि सुरक्षित चालण्याचे सल्ले द्या",
        ]
    return [
        f"What tasks or medicines are open for {elder_name}?",
        f"How is {elder_name}'s recent wellness diary?",
        "Share hydration and fall-safety tips",
    ]

def answer_health_query(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    *,
    message: str,
    language: LanguageCode,
    history: list[dict[str, str]] | None = None,
) -> AssistantChatResponse:
    day_plan = care_service.get_day_plan(db, household, actor)
    wellness_entries = care_service.list_wellness_entries(db, household.id)
    tz = household.time_zone or "Asia/Kolkata"
    mumbai_now, _ = get_india_now(sync_google=False, zone_name=tz)

    open_tasks = [t for t in day_plan.items if t.status == "open"]
    referenced_tasks = [
        f"{t.title} ({_format_due_datetime(t.due_at, tz)}, {t.owner.name})"
        for t in open_tasks[:5]
    ]
    all_schedule_lines = [
        f"- [{t.status.upper()}] {t.title} | {t.kind} | Due {_format_due_datetime(t.due_at, tz)} | Assigned: {t.owner.name}"
        for t in day_plan.items[:12]
    ]
    wellness_lines = [
        f"[{entry.mood}] {entry.note} (by {entry.author.name} at {entry.recorded_at[:16]})"
        for entry in wellness_entries[:4]
    ]
    recent_emergencies = db.scalars(
        select(EmergencyAlert)
        .where(EmergencyAlert.household_id == household.id)
        .order_by(EmergencyAlert.created_at.desc())
        .limit(3)
    ).all()
    emergency_lines = [
        f"- {e.status}: {e.emergency_type} ({e.reason}) at {e.created_at}"
        for e in recent_emergencies
    ]

    triage_level, suggest_sos = _detect_triage(message)

    nvidia_result: tuple[str, str] | None = None
    try:
        nvidia_result = _try_nvidia_reply(
            message=message,
            language=language,
            viewer_name=actor.name,
            viewer_role=actor.role,
            elder_name=day_plan.elder_name,
            household_name=day_plan.household_name,
            address_label=household.address_label or "Mumbai, India",
            mumbai_time_str=mumbai_now.strftime("%A, %d %b %Y, %I:%M %p IST"),
            tasks_summary="\n".join(all_schedule_lines) if all_schedule_lines else "No tasks recorded yet.",
            wellness_summary="\n".join(wellness_lines) if wellness_lines else "No wellness logs yet.",
            emergencies_summary="\n".join(emergency_lines) if emergency_lines else "No recent emergencies.",
            triage_level=triage_level,
            history=history or [],
        )
    except HTTPException:
        nvidia_result = None

    if nvidia_result:
        reply_text, model_used = nvidia_result
        return AssistantChatResponse(
            reply=reply_text,
            triage_level=triage_level,
            suggest_sos=suggest_sos,
            referenced_tasks=referenced_tasks,
            suggested_prompts=_prompts_for_elder(language, day_plan.elder_name),
            disclaimer=DISCLAIMERS[language],
            provider="nvidia",
            model_used=model_used,
        )

    gemini_reply = _try_gemini_reply(
        message=message,
        language=language,
        viewer_name=actor.name,
        elder_name=day_plan.elder_name,
        household_name=day_plan.household_name,
        tasks_summary="; ".join(referenced_tasks) or "All tasks done",
        wellness_summary="; ".join(wellness_lines) or "No recent wellness entries.",
        triage_level=triage_level,
    )
    if gemini_reply:
        return AssistantChatResponse(
            reply=gemini_reply,
            triage_level=triage_level,
            suggest_sos=suggest_sos,
            referenced_tasks=referenced_tasks,
            suggested_prompts=_prompts_for_elder(language, day_plan.elder_name),
            disclaimer=DISCLAIMERS[language],
            provider="gemini",
            model_used=get_settings().gemini_model,
        )

    reply = _build_local_reply(
        message=message,
        language=language,
        elder_name=day_plan.elder_name,
        household_name=day_plan.household_name,
        triage_level=triage_level,
        open_tasks_lines=referenced_tasks,
        wellness_lines=wellness_lines,
    )

    return AssistantChatResponse(
        reply=reply,
        triage_level=triage_level,
        suggest_sos=suggest_sos,
        referenced_tasks=referenced_tasks,
        suggested_prompts=_prompts_for_elder(language, day_plan.elder_name),
        disclaimer=DISCLAIMERS[language],
        provider="care-engine",
        model_used=None,
    )

def answer_api_chat(
    db: Session,
    *,
    message: str,
    language: LanguageCode = "en",
    history: list[dict[str, str]] | None = None,
    household: Household | None = None,
    actor: HouseholdMember | None = None,
) -> SimpleChatResponse:
    settings = get_settings()
    if not settings.nvidia_configured:
        raise HTTPException(
            status_code=503,
            detail="NVIDIA_API_KEY is not configured on the backend service.",
        )

    tz = (household.time_zone if household else None) or "Asia/Kolkata"
    mumbai_now, _ = get_india_now(sync_google=False, zone_name=tz)
    triage_level, suggest_sos = _detect_triage(message)

    referenced_tasks: list[str] = []
    tasks_summary = "No household session attached — general elder care routine & wellness guidance only."
    wellness_summary = "General wellness tips mode."
    emergencies_summary = "Independent emergency SOS endpoints active."
    elder_name = "Older Adult"
    household_name = "Elder Care AI"
    address_label = "India"
    viewer_name = "User"
    viewer_role = "guest"

    if household and actor:
        day_plan = care_service.get_day_plan(db, household, actor)
        wellness_entries = care_service.list_wellness_entries(db, household.id)
        open_tasks = [t for t in day_plan.items if t.status == "open"]
        referenced_tasks = [
            f"{t.title} ({_format_due_datetime(t.due_at, tz)}, {t.owner.name})"
            for t in open_tasks[:5]
        ]
        all_schedule_lines = [
            f"- [{t.status.upper()}] {t.title} | {t.kind} | Due {_format_due_datetime(t.due_at, tz)} | Assigned: {t.owner.name}"
            for t in day_plan.items[:12]
        ]
        wellness_lines = [
            f"[{entry.mood}] {entry.note} (by {entry.author.name} at {entry.recorded_at[:16]})"
            for entry in wellness_entries[:4]
        ]
        recent_emergencies = db.scalars(
            select(EmergencyAlert)
            .where(EmergencyAlert.household_id == household.id)
            .order_by(EmergencyAlert.created_at.desc())
            .limit(3)
        ).all()
        tasks_summary = "\n".join(all_schedule_lines) if all_schedule_lines else "No tasks recorded yet."
        wellness_summary = "\n".join(wellness_lines) if wellness_lines else "No wellness logs yet."
        emergencies_summary = (
            "\n".join(f"- {e.status}: {e.emergency_type} ({e.reason}) at {e.created_at}" for e in recent_emergencies)
            if recent_emergencies
            else "No recent emergencies."
        )
        elder_name = day_plan.elder_name
        household_name = day_plan.household_name
        address_label = household.address_label or "Mumbai, India"
        viewer_name = actor.name
        viewer_role = actor.role

    nvidia_result = _try_nvidia_reply(
        message=message,
        language=language,
        viewer_name=viewer_name,
        viewer_role=viewer_role,
        elder_name=elder_name,
        household_name=household_name,
        address_label=address_label,
        mumbai_time_str=mumbai_now.strftime("%A, %d %b %Y, %I:%M %p IST"),
        tasks_summary=tasks_summary,
        wellness_summary=wellness_summary,
        emergencies_summary=emergencies_summary,
        triage_level=triage_level,
        history=history or [],
    )
    if not nvidia_result:
        raise HTTPException(
            status_code=502,
            detail="NVIDIA NIM did not return a completion. Please check NVIDIA_API_KEY and retry.",
        )

    reply_text, model_used = nvidia_result
    prompts = _prompts_for_elder(language, elder_name) if household else list(DEFAULT_PROMPTS[language])
    return SimpleChatResponse(
        success=True,
        reply=reply_text,
        triage_level=triage_level,
        suggest_sos=suggest_sos,
        referenced_tasks=referenced_tasks,
        suggested_prompts=prompts,
        disclaimer=DISCLAIMERS[language],
        provider="nvidia",
        model_used=model_used,
    )


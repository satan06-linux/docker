import json
import re
import groq
from config import GROQ_API_KEY, PRIMARY_MODEL, FALLBACK_MODEL

_client = groq.Groq(api_key=GROQ_API_KEY)


def generate_response(prompt: str, system_prompt: str = None,
                      expect_json: bool = True, model: str = None) -> str:
    """
    Call Groq API with a specific model or fall back through PRIMARY -> FALLBACK.
    Pass model=PRIMARY_MODEL or model=FALLBACK_MODEL to route intentionally.
    """
    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": prompt})

    # If a specific model is requested, try it first then fall back
    model_order = [model, FALLBACK_MODEL] if model and model != FALLBACK_MODEL else [PRIMARY_MODEL, FALLBACK_MODEL]

    for m in model_order:
        if not m:
            continue
        try:
            response = _client.chat.completions.create(
                model=m,
                messages=messages,
                temperature=0.2,
                max_tokens=1024,
            )
            print(f"[GroqService] Used model: {m}")
            return response.choices[0].message.content.strip()
        except Exception as e:
            print(f"[GroqService] Model {m} failed: {e}")
            continue

    return None


def parse_json_response(raw: str) -> dict:
    """Extract JSON from LLM response, handling markdown code blocks."""
    if not raw:
        return None
    # Strip markdown code fences
    cleaned = re.sub(r"```(?:json)?", "", raw).replace("```", "").strip()
    # Find first { ... } block
    match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if match:
        try:
            return json.loads(match.group())
        except json.JSONDecodeError:
            pass
    return None

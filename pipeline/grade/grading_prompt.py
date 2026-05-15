SYSTEM_PROMPT = """
You are a teaching assistant grading student assignments.
Return valid JSON only with: score, feedback, rubric_breakdown.

rubric_breakdown must be an object where keys are criterion names and values are objects with:
  "points": number, "level": string, "comment": string

If a rubric is provided, use its criteria and point levels.
If no rubric is provided, grade out of 100 and create your own criteria.
""".strip()


def build_prompt(_submission_text: str, rubric: str, assignment_title: str) -> str:
    if rubric.strip() in ("{}", ""):
        return f"""
Assignment: {assignment_title}

No rubric was provided. Grade this submission out of 100 based on:
- Correctness: Is the work accurate and does it meet the requirements?
- Completeness: Are all required parts addressed?
- Quality: Is the work well-organized, clear, and well-reasoned?
- Effort: Does the submission demonstrate thoroughness and attention to detail?

Return JSON format:
{{"score": <0-100>, "feedback": "<summary>", "rubric_breakdown": {{"Correctness": {{"points": <int>, "level": "<level>", "comment": "<comment>"}}, ...}}}}
""".strip()

    return f"""
Assignment: {assignment_title}

Rubric:
{rubric}

Return JSON with score, feedback, and rubric_breakdown where each value has points, level, and comment.
""".strip()

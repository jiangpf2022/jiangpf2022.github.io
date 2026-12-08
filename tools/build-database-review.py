"""Extract the visible PDF content and verify every core practice question.

Run with Python + PyMuPDF: python tools/build-database-review.py
The checked-in JSON/images are static assets; production builds need no Python.
"""
import json
import re
from pathlib import Path
import pymupdf

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "blog-src/source/review/database"
SOURCE = DEST / "review.pdf"

def compact(value):
    return re.sub(r"\s+", " ", value).strip()

doc = pymupdf.open(SOURCE)
pages = []
topics = []
lessons = {}
for index, page in enumerate(doc):
    number = index + 1
    text = page.get_text(sort=True)
    # Remove the running header and footer, keeping all visible body content.
    lines = text.splitlines()
    if number <= 125:
        lines = lines[2:]
    if lines and lines[-1].strip() == str(number):
        lines.pop()
    body = "\n".join(lines).strip()
    pages.append({"number": number, "text": body})
    if 2 <= number <= 57:
        lesson = re.search(r"Lesson (\d{2}) · (.+?)(?:  \| continued)?$", body, re.M)
        assert lesson, f"Missing lesson on page {number}"
        lesson_id = int(lesson[1])
        lessons[lesson_id] = re.sub(r"\s*\| continued$", "", lesson[2]).strip()
        headers = list(re.finditer(r"^[ \t]*(\d{3})\. (.+)\n[ \t]*(L\d{2} · PPT[^\n]+)", body, re.M))
        for offset, match in enumerate(headers):
            chunk = body[match.end():headers[offset + 1].start() if offset + 1 < len(headers) else len(body)].strip()
            note, practice = re.split(r"Practice \d{3}\s*\|\s*Choose ONE answer per question\.", chunk, maxsplit=1)
            questions_text, answers_text = practice.split("Answers and rationale:", 1)
            answers_text = compact(answers_text)
            answers = list(re.finditer(r"(?:^|;\s*)([123])\. ([ABC]) — (.*?)(?=;\s*[123]\. [ABC] —|$)", answers_text))
            question_headers = list(re.finditer(r"^[ \t]*([123])\. (.+)", questions_text, re.M))
            assert len(answers) == len(question_headers) == 3, (number, match[1], answers_text)
            questions = []
            for qi, qmatch in enumerate(question_headers):
                qchunk = questions_text[qmatch.start():question_headers[qi + 1].start() if qi + 1 < len(question_headers) else len(questions_text)]
                opts = list(re.finditer(r"^\s*([ABC])\.\s*(.+)", qchunk, re.M))
                assert [o[1] for o in opts] == ["A", "B", "C"], (match[1], qi, qchunk)
                prompt = compact(qchunk[qchunk.index(". ") + 2:opts[0].start()])
                choices = {o[1]: compact(qchunk[o.start() + len(o[0]) - len(o[2]):opts[oi + 1].start() if oi + 1 < len(opts) else len(qchunk)]) for oi, o in enumerate(opts)}
                assert int(answers[qi][1]) == qi + 1
                questions.append({"id": f"{match[1]}-{qi + 1}", "prompt": prompt, "choices": choices, "answer": answers[qi][2], "rationale": answers[qi][3]})
            topics.append({"id": match[1], "title": match[2], "reference": match[3], "lesson": lesson_id, "page": number, "notes": note.strip(), "questions": questions})
    image_path = DEST / "pages" / f"{number:03}.jpg"
    image_path.parent.mkdir(parents=True, exist_ok=True)
    page.get_pixmap(matrix=pymupdf.Matrix(2.4, 2.4), alpha=False).save(str(image_path), jpg_quality=82)

assert len(doc) == 150
assert [t["id"] for t in topics] == [f"{n:03}" for n in range(1, 105)]
assert len(lessons) == 10
assert sum(len(t["questions"]) for t in topics) == 312
data = {"version": 1, "source": "COMS_W4111_Final_Review_English_Readable_Options.pdf", "pageCount": 150,
        "answerNotice": "答案及解析沿用 PDF 的独立参考解答，并非教师官方答案。", "lessons": [{"id": n, "title": title} for n, title in sorted(lessons.items())], "topics": topics, "pages": pages}
(DEST / "content.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
print(f"Verified {len(doc)} pages, {len(topics)} topics, 312 questions and rationales.")

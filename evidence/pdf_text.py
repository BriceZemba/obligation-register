"""Text of a PDF with pypdf, for reports whose tables the JavaScript reader splits badly.

Usage: python evidence/pdf_text.py report.pdf > report.txt
"""
import sys

import pypdf

reader = pypdf.PdfReader(sys.argv[1])
sys.stdout.reconfigure(encoding="utf-8")
print("\n".join(page.extract_text() or "" for page in reader.pages))

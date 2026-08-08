import importlib.util, os, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('mp', os.path.join(REPO, 'python', 'resume_pdf.py'))
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

sample = '''Ravi Kumar
Software Engineer
ravi@example.com  |  +91 98765 43210  |  Bengaluru, India

PROFESSIONAL SUMMARY
Engineer with 5 years of Python and web development experience.

EXPERIENCE
- Senior Engineer at Acme Corp (2021 - Present)
  - Led a team of 5 engineers
  - Shipped CI/CD pipeline

EDUCATION
- B.Tech CSE at NIT (2016 - 2020)

SKILLS
- React, JavaScript, SQL, Docker

PROJECTS
- Resume AI

CERTIFICATIONS
- AWS Solutions Architect

LANGUAGES
- English (Native)
- Hindi (Fluent)
'''

outdir = '/tmp/vg_pdf_test'
os.makedirs(outdir, exist_ok=True)
for t in ['professional', 'modern', 'minimal', 'google', 'microsoft']:
    for c in ['emerald', 'blue', 'slate']:
        b = mod.generate_resume_pdf(
            sample, name='Ravi Kumar', phone='+91 98765 43210',
            email='ravi@example.com', location='Bengaluru, India',
            template=t, color_theme=c,
        )
        p = os.path.join(outdir, f'{t}_{c}.pdf')
        with open(p, 'wb') as f:
            f.write(b)
        print(t, c, 'OK', len(b), 'bytes, magic:', b[:5])

# Invalid inputs must fall back safely, never crash
fallbacks = [
    ('bogus-template', 'emerald'),
    ('professional', 'bogus-color'),
    ('', ''),
]
for t, c in fallbacks:
    try:
        b = mod.generate_resume_pdf(
            sample, template=t, color_theme=c,
        )
        assert b[:5] == b'%PDF-', f'fallback {t}/{c} did not produce a PDF'
        print('FALLBACK OK', repr(t), repr(c), len(b), 'bytes')
    except Exception as e:
        print('FALLBACK FAIL', repr(t), repr(c), e)
        raise

# Malformed/empty input must not crash
try:
    b = mod.generate_resume_pdf('', template='modern', color_theme='blue')
    assert b[:5] == b'%PDF-'
    print('EMPTY-INPUT OK', len(b), 'bytes')
except Exception as e:
    print('EMPTY-INPUT FAIL', e)
    raise

# Distinct templates must produce distinct layouts (not silently one layout)
import hashlib
sizes = {}
for t in ['professional', 'modern', 'minimal', 'google', 'microsoft']:
    b = mod.generate_resume_pdf(sample, template=t, color_theme='emerald')
    sizes[t] = len(b)
assert len(set(sizes.values())) >= 4, f'templates collapsed to one layout: {sizes}'
print('TEMPLATE-DISTINCT OK', sizes)